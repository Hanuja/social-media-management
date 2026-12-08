<?php

declare(strict_types=1);

require_once __DIR__ . '/../helpers/post-media.php';
require_once __DIR__ . '/../models/SocialAccount.php';
require_once __DIR__ . '/../models/ActivityLog.php';
require_once __DIR__ . '/SocialApiService.php';
require_once __DIR__ . '/SocialOAuthService.php';
require_once __DIR__ . '/PostProviderPublisher.php';

final class PostPublishingService
{
    public static function publish(int $postId, int $adminId, array $accountIds, bool $continueInstagram): array
    {
        $pdo = db();
        $lock = $pdo->prepare('SELECT pg_try_advisory_lock(20451, CAST(? AS integer))');
        $lock->execute([$postId]);
        if (!$lock->fetchColumn()) throw new DomainException('This post already has a publishing request in progress.', 409);

        try {
            $statement = $pdo->prepare('SELECT * FROM social_posts WHERE id = ?');
            $statement->execute([$postId]);
            $post = $statement->fetch();
            if (!$post) throw new DomainException('Post not found.', 404);
            if (!in_array($post['status'], ['approved', 'partial'], true)) {
                throw new DomainException('Only approved posts with unpublished destinations can be sent.', 409);
            }

            // A prior request that lost its lock may already have reached a provider.
            $recovered = $pdo->prepare("UPDATE post_targets SET status = 'unknown', updated_at = NOW(),
                error_message = 'The previous request ended before confirmation. Check the platform before posting again.'
                WHERE post_id = ? AND status = 'publishing'");
            $recovered->execute([$postId]);
            if ($recovered->rowCount()) self::updatePostStatus($pdo, $postId);

            $placeholders = implode(', ', array_fill(0, count($accountIds), '?'));
            $eligible = $continueInstagram
                ? "t.status = 'submitted' AND a.platform = 'instagram' AND t.external_id IS NOT NULL
                    AND t.updated_at <= NOW() - INTERVAL '1 minute'"
                : "t.status IN ('ready', 'failed')";
            $targetsQuery = $pdo->prepare("SELECT t.* FROM post_targets t JOIN social_accounts a ON a.id = t.account_id
                WHERE t.post_id = ? AND t.account_id IN ($placeholders) AND $eligible ORDER BY t.account_id");
            $targetsQuery->execute([$postId, ...$accountIds]);
            $targets = $targetsQuery->fetchAll();
            if (!$targets) throw new DomainException($continueInstagram
                ? 'No Instagram container is ready to check. Wait at least one minute after the last check.'
                : 'No destinations are eligible for publishing. Submitted or unconfirmed deliveries are not retried.', 409);

            $media = [];
            $entries = json_decode($post['media'], true, flags: JSON_THROW_ON_ERROR);
            if (!$entries && $post['media_url']) $entries = [['url' => $post['media_url']]];
            foreach ($entries as $entry) {
                $file = post_media_from_url($entry['url']);
                if (!$file) {
                    if ($continueInstagram) continue;
                    throw new DomainException('An attachment is missing or is not a supported local upload.', 422);
                }
                $media[] = $file + ['url' => $entry['url'], 'name' => $entry['name'] ?? basename($file['path'])];
            }

            $claim = $pdo->prepare("UPDATE post_targets SET status = 'publishing', error_message = NULL, updated_at = NOW()
                WHERE post_id = ? AND account_id = ? AND status = ?");
            foreach ($targets as $target) {
                $accountId = (int) $target['account_id'];
                $account = SocialAccount::find($accountId);
                $content = ['title' => $post['title'], 'caption' => $target['caption'] ?? $post['content']];
                foreach (['description', 'location'] as $key) $content[$key] = $target[$key] ?? $post[$key] ?? '';
                foreach (['hashtags', 'mentions'] as $key) {
                    $content[$key] = json_decode($target[$key] ?? $post[$key], true, flags: JSON_THROW_ON_ERROR);
                }

                $claim->execute([$postId, $accountId, $target['status']]);
                if (!$claim->rowCount()) continue;
                $container = $continueInstagram ? $target['external_id'] : null;
                $result = self::send($account, $content, $media, $container);
                if ($container !== null && $result['status'] !== 'published') {
                    if ($result['status'] === 'failed') $result['status'] = 'submitted';
                    $result['external_id'] = $container;
                }
                self::record($pdo, $postId, $accountId, $account['platform'], $content, $media, $result);
            }

            ActivityLog::log($adminId, 'post.publish', 'post', $postId, 'Attempted publication for approved destinations');
            $deliveries = $pdo->prepare("SELECT t.account_id, a.platform, t.status, t.external_id, t.external_url, t.error_message AS message
                FROM post_targets t JOIN social_accounts a ON a.id = t.account_id
                WHERE t.post_id = ? AND t.account_id IN ($placeholders) ORDER BY t.account_id");
            $deliveries->execute([$postId, ...$accountIds]);
            $statusQuery = $pdo->prepare('SELECT status FROM social_posts WHERE id = ?');
            $statusQuery->execute([$postId]);
            return ['id' => $postId, 'status' => $statusQuery->fetchColumn(), 'results' => $deliveries->fetchAll()];
        } finally {
            $pdo->prepare('SELECT pg_advisory_unlock(20451, CAST(? AS integer))')->execute([$postId]);
        }
    }

    private static function send(array $account, array $content, array $media, ?string $container): array
    {
        try {
            if ($account['is_demo'] || !in_array($account['status'], ['connected', 'expired'], true)
                || !$account['platform_account_id'] || !$account['access_token_encrypted']) {
                throw new SocialOAuthException('Connect a live account before publishing.', 409);
            }
            if ($container === null) PostProviderPublisher::validate($account, $content, $media);
            elseif (!SocialOAuthService::publishingEnabled('instagram')) throw new PostProviderException('Publishing is not enabled for Instagram.');
            $access = self::accessToken($account);
        } catch (SocialOAuthException | PostProviderException $error) {
            return ['status' => 'failed', 'message' => $error->getMessage()];
        }

        try {
            return $container === null
                ? PostProviderPublisher::deliver($account, $access, $content, $media)
                : PostProviderPublisher::continueInstagram($account, $access, $container);
        } catch (PostProviderException $error) {
            return ['status' => $error->uncertain ? 'unknown' : 'failed', 'message' => $error->getMessage()];
        } catch (Throwable $error) {
            error_log('Post delivery ended unexpectedly for ' . $account['platform'] . ': ' . get_class($error));
            return ['status' => 'unknown', 'message' => 'The provider result could not be confirmed. Check the platform before posting again.'];
        }
    }

    private static function accessToken(array &$account): string
    {
        SocialOAuthService::requireConfiguration($account['platform']);
        $blob = $account['access_token_encrypted'];
        $access = SocialApiService::decryptToken($blob);
        if (!$access) throw new SocialOAuthException('Stored authorization is no longer usable. Reconnect the account.', 409);
        $token = [
            'access' => $access,
            'refresh' => $account['refresh_token_encrypted'] ? SocialApiService::decryptToken($account['refresh_token_encrypted']) : null,
            'expires' => $account['token_expires_at'] ? strtotime($account['token_expires_at']) : null,
            'scopes' => $account['scopes'] ?? '',
        ];
        $current = SocialOAuthService::refresh($account['platform'], $token);
        if ($current !== $token) {
            $update = db()->prepare("UPDATE social_accounts SET access_token_encrypted = ?, refresh_token_encrypted = ?,
                token_expires_at = ?, scopes = ?, status = 'connected', updated_at = NOW()
                WHERE id = ? AND access_token_encrypted = ?");
            $update->execute([
                SocialApiService::encryptToken($current['access']),
                $current['refresh'] ? SocialApiService::encryptToken($current['refresh']) : null,
                $current['expires'] ? gmdate('c', $current['expires']) : null,
                $current['scopes'], $account['id'], $blob,
            ]);
            if (!$update->rowCount()) throw new SocialOAuthException('The account connection changed. Try again.', 409);
            $account['scopes'] = $current['scopes'];
        } else {
            $check = db()->prepare("SELECT 1 FROM social_accounts WHERE id = ? AND access_token_encrypted = ? AND status IN ('connected', 'expired')");
            $check->execute([$account['id'], $blob]);
            if (!$check->fetchColumn()) throw new SocialOAuthException('The account connection changed. Try again.', 409);
        }
        return $current['access'];
    }

    private static function record(PDO $pdo, int $postId, int $accountId, string $platform, array $content, array $media, array $result): void
    {
        $pdo->beginTransaction();
        try {
            $status = $result['status'];
            $externalId = $result['external_id'] ?? null;
            $externalUrl = $result['external_url'] ?? null;
            $pdo->prepare('UPDATE post_targets SET status = ?, external_id = ?, external_url = ?, error_message = ?, updated_at = NOW()
                WHERE post_id = ? AND account_id = ?')->execute([$status, $externalId, $externalUrl, $result['message'] ?? null, $postId, $accountId]);
            if ($status === 'published') {
                $thumbnail = null;
                foreach ($media as $file) {
                    if (str_starts_with($file['mime'], 'image/')) {
                        $thumbnail = $file['url'];
                        break;
                    }
                }
                $pdo->prepare('INSERT INTO published_posts (post_id, account_id, platform, external_post_id, post_url, thumbnail_url, description)
                    VALUES (?, ?, ?, ?, ?, ?, ?)')->execute([$postId, $accountId, $platform, $externalId, $externalUrl, $thumbnail, $content['description'] ?: $content['caption']]);
            }
            self::updatePostStatus($pdo, $postId);
            $pdo->commit();
        } catch (Throwable $error) {
            $pdo->rollBack();
            throw $error;
        }
    }

    private static function updatePostStatus(PDO $pdo, int $postId): void
    {
        $statusQuery = $pdo->prepare("SELECT CASE WHEN bool_and(status = 'published') THEN 'published'
            WHEN bool_or(status IN ('published', 'submitted', 'unknown')) THEN 'partial'
            ELSE 'approved' END FROM post_targets WHERE post_id = ?");
        $statusQuery->execute([$postId]);
        $status = $statusQuery->fetchColumn();
        $pdo->prepare('UPDATE social_posts SET status = ?, updated_at = NOW() WHERE id = ?')->execute([$status, $postId]);
        if ($status === 'published') {
            $pdo->prepare("UPDATE scheduled_posts SET status = 'published', updated_at = NOW() WHERE post_id = ? AND status = 'scheduled'")
                ->execute([$postId]);
        }
    }
}
