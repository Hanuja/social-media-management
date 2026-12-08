<?php

declare(strict_types=1);

require_once __DIR__ . '/SocialApiService.php';
require_once __DIR__ . '/SocialOAuthService.php';
require_once __DIR__ . '/../models/ActivityLog.php';

final class SocialAccountConnection
{
    public static function start(int $adminId, string $platform, ?int $accountId): array
    {
        $account = $accountId === null ? null : SocialAccount::find($accountId);
        if ($accountId !== null && (!$account || $account['is_demo'] || $account['platform'] !== $platform || !$account['platform_account_id'])) {
            throw new SocialOAuthException('This account cannot be reconnected to that platform.', 404);
        }
        $state = bin2hex(random_bytes(32));
        $verifier = $platform === 'youtube' ? bin2hex(random_bytes(32)) : null;
        $url = SocialOAuthService::authorize($platform, $state, $verifier);
        db()->exec('DELETE FROM social_oauth_attempts WHERE expires_at <= NOW()');
        db()->prepare("INSERT INTO social_oauth_attempts (state_hash, admin_id, account_id, platform, pkce_verifier, expires_at)
                       VALUES (?, ?, ?, ?, ?, NOW() + INTERVAL '10 minutes')")
            ->execute([hash('sha256', $state), $adminId, $accountId, $platform, $verifier]);
        return ['url' => $url, 'state' => $state];
    }

    public static function complete(int $adminId, string $platform, string $state, string $code): array
    {
        $pdo = db();
        $consume = $pdo->prepare('DELETE FROM social_oauth_attempts WHERE state_hash = ? AND admin_id = ? AND platform = ? AND expires_at > NOW()
                                 RETURNING account_id, pkce_verifier');
        $consume->execute([hash('sha256', $state), $adminId, $platform]);
        $attempt = $consume->fetch();
        if (!$attempt) throw new SocialOAuthException('This authorization request is invalid or expired. Connect again.', 422);

        $target = $attempt['account_id'] === null ? null : SocialAccount::find((int) $attempt['account_id']);
        if ($attempt['account_id'] !== null && !$target) throw new SocialOAuthException('Account not found.', 404);
        $wanted = $target['platform_account_id'] ?? null;
        $accounts = SocialOAuthService::exchange($platform, $code, $attempt['pkce_verifier'], $wanted);
        if ($wanted !== null) $accounts = array_filter($accounts, static fn($entry) => $entry['profile']['id'] === $wanted);
        if (!$accounts) throw new SocialOAuthException($wanted !== null
            ? 'The platform did not authorize this account. Select the same account when reconnecting.'
            : 'No supported accounts were authorized. Check the platform permissions and try again.', 422);

        if ($platform === 'facebook' && $wanted === null) return self::stageFacebookPages($adminId, $accounts);
        return ['count' => self::saveAccounts($adminId, $platform, $accounts)];
    }

    private static function stageFacebookPages(int $adminId, #[\SensitiveParameter] array $accounts): array
    {
        $eligible = [];
        foreach ($accounts as $entry) {
            $id = $entry['profile']['id'];
            if (preg_match('/^[0-9]{1,30}$/D', $id)) $eligible[$id] = $entry;
        }
        if (!$eligible) throw new SocialOAuthException('Facebook did not return any eligible Pages.', 422);
        $selection = bin2hex(random_bytes(32));
        $options = array_values($eligible);
        $pdo = db();
        $pdo->exec('DELETE FROM facebook_page_selections WHERE expires_at <= NOW()');
        $pdo->prepare("INSERT INTO facebook_page_selections (admin_id, selection_hash, accounts_encrypted, expires_at)
            VALUES (?, ?, ?, NOW() + INTERVAL '10 minutes')
            ON CONFLICT (admin_id) DO UPDATE SET selection_hash = EXCLUDED.selection_hash,
                accounts_encrypted = EXCLUDED.accounts_encrypted, expires_at = EXCLUDED.expires_at")
            ->execute([$adminId, hash('sha256', $selection), SocialApiService::encryptToken(json_encode($options, JSON_THROW_ON_ERROR))]);
        $pages = array_map(static fn(array $row): array => array_intersect_key($row['profile'], array_flip(['id', 'name', 'handle', 'avatar'])), $options);
        return ['selection' => $selection, 'pages' => $pages];
    }

    public static function selectFacebookPages(int $adminId, string $selection, array $pageIds): int
    {
        if ($pageIds) SocialOAuthService::requireConfiguration('facebook');
        $pdo = db();
        $pdo->exec('DELETE FROM facebook_page_selections WHERE expires_at <= NOW()');
        $consume = $pdo->prepare('DELETE FROM facebook_page_selections WHERE admin_id = ? AND selection_hash = ? AND expires_at > NOW()
            RETURNING accounts_encrypted');
        $consume->execute([$adminId, hash('sha256', $selection)]);
        $encrypted = $consume->fetchColumn();
        $consume->closeCursor();
        if ($encrypted === false) throw new SocialOAuthException('This Page selection is invalid or expired. Connect again.', 422);
        if (!$pageIds) return 0;

        $plain = SocialApiService::decryptToken($encrypted);
        if ($plain === null) throw new SocialOAuthException('The Page selection could not be opened. Connect again.', 409);
        $accounts = json_decode($plain, true, flags: JSON_THROW_ON_ERROR);
        $selected = array_filter($accounts, static fn(array $row): bool => in_array($row['profile']['id'], $pageIds, true));
        if (count($selected) !== count($pageIds)) throw new SocialOAuthException('Only Pages authorized in this login can be connected. Connect again.', 422);
        return self::saveAccounts($adminId, 'facebook', $selected);
    }

    private static function saveAccounts(int $adminId, string $platform, #[\SensitiveParameter] array $accounts): int
    {
        $pdo = db();
        $pdo->beginTransaction();
        try {
            $save = $pdo->prepare("INSERT INTO social_accounts
                (platform_id, platform, platform_account_id, account_name, handle, profile_image_url, followers_count, following_count, posts_count,
                 video_views_count, access_token_encrypted, refresh_token_encrypted, token_expires_at, scopes, status, is_demo, connected_at, last_synced_at)
                VALUES ((SELECT id FROM social_platforms WHERE slug = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'connected', FALSE, NOW(), NOW())
                ON CONFLICT (platform, platform_account_id) WHERE NOT is_demo AND platform_account_id IS NOT NULL DO UPDATE SET
                    account_name = EXCLUDED.account_name, handle = EXCLUDED.handle, profile_image_url = EXCLUDED.profile_image_url,
                    followers_count = EXCLUDED.followers_count, following_count = EXCLUDED.following_count, posts_count = EXCLUDED.posts_count,
                    video_views_count = EXCLUDED.video_views_count,
                    access_token_encrypted = EXCLUDED.access_token_encrypted, refresh_token_encrypted = EXCLUDED.refresh_token_encrypted,
                    token_expires_at = EXCLUDED.token_expires_at, scopes = EXCLUDED.scopes, status = 'connected',
                    connected_at = NOW(), last_synced_at = NOW(), updated_at = NOW()
                RETURNING id");
            $ids = [];
            foreach ($accounts as ['profile' => $profile, 'token' => $token]) {
                $save->execute([$platform, $platform, $profile['id'], ...self::profileFields($profile), ...self::tokenFields($token)]);
                $id = (int) $save->fetchColumn();
                self::recordSnapshot($id);
                self::logSync($id, $platform, null);
                $ids[] = $id;
            }
            $pdo->commit();
        } catch (Throwable $error) {
            $pdo->rollBack();
            throw $error;
        }
        foreach ($ids as $id) ActivityLog::log($adminId, 'account.connect', 'social_account', $id, 'Authorized an account via ' . $platform);
        return count($ids);
    }

    public static function disconnect(int $adminId, int $id): void
    {
        $pdo = db();
        $pdo->beginTransaction();
        try {
            $update = $pdo->prepare("UPDATE social_accounts SET status = 'disconnected', access_token_encrypted = NULL,
                refresh_token_encrypted = NULL, token_expires_at = NULL, scopes = NULL, updated_at = NOW() WHERE id = ? AND NOT is_demo");
            $update->execute([$id]);
            if (!$update->rowCount()) throw new SocialOAuthException('Live account not found.', 404);
            $pdo->prepare('DELETE FROM oauth_tokens WHERE account_id = ?')->execute([$id]);
            $pdo->prepare('DELETE FROM social_oauth_attempts WHERE account_id = ?')->execute([$id]);
            $pdo->commit();
        } catch (Throwable $error) {
            $pdo->rollBack();
            throw $error;
        }
        ActivityLog::log($adminId, 'account.disconnect', 'social_account', $id, 'Disconnected an OAuth account');
    }

    public static function syncAll(int $adminId, int $after): array
    {
        $query = db()->prepare("SELECT id FROM social_accounts WHERE id > ? AND NOT is_demo
            AND platform_account_id IS NOT NULL AND access_token_encrypted IS NOT NULL
            AND (status = 'connected' AND (token_expires_at IS NULL OR token_expires_at > NOW())
                OR status IN ('connected', 'expired') AND refresh_token_encrypted IS NOT NULL)
            ORDER BY id LIMIT 5");
        $query->execute([$after]);
        $ids = $query->fetchAll(PDO::FETCH_COLUMN);
        $items = [];
        $rateLimited = false;
        $deadline = microtime(true) + 10;
        // Do not start another provider call late in the HTTP request; the client continues at the cursor.
        foreach (array_slice($ids, 0, 4) as $id) {
            $id = (int) $id;
            try {
                $items[] = ['id' => $id, 'status' => 'success', 'last_synced_at' => self::sync($adminId, $id)];
            } catch (SocialOAuthException $error) {
                $items[] = ['id' => $id, 'status' => 'failed', 'message' => $error->getMessage()];
                $rateLimited = $error->getCode() === 429;
            }
            $after = $id;
            if ($rateLimited || microtime(true) >= $deadline) break;
        }
        $more = count($items) < count($ids);
        return ['items' => $items, 'next_after' => $more && !$rateLimited ? $after : null, 'paused' => $more && $rateLimited];
    }

    public static function sync(int $adminId, int $id): string
    {
        $lock = db()->prepare('SELECT pg_try_advisory_lock(912604, ?)');
        $lock->execute([$id]);
        if (!$lock->fetchColumn()) throw new SocialOAuthException('This account is already synchronizing.', 409);
        try {
            return self::syncProfile($adminId, $id);
        } finally {
            db()->prepare('SELECT pg_advisory_unlock(912604, ?)')->execute([$id]);
        }
    }

    private static function syncProfile(int $adminId, int $id): string
    {
        $account = SocialAccount::find($id);
        if (!$account) throw new SocialOAuthException('Account not found.', 404);
        $blob = $account['access_token_encrypted'];
        if ($account['is_demo'] || !in_array($account['status'], ['connected', 'expired'], true) || !$account['platform_account_id'] || !$blob) {
            throw new SocialOAuthException('This account needs a live OAuth connection to synchronize.', 409);
        }
        $platform = $account['platform'];
        $pdo = db();
        try {
            SocialOAuthService::requireConfiguration($platform);
            $access = SocialApiService::decryptToken($blob);
            if (!$access) throw new SocialOAuthException('Stored authorization is no longer usable. Reconnect the account.', 409);
            $token = ['access' => $access, 'refresh' => $account['refresh_token_encrypted'] ? SocialApiService::decryptToken($account['refresh_token_encrypted']) : null,
                      'expires' => $account['token_expires_at'] ? strtotime($account['token_expires_at']) : null, 'scopes' => $account['scopes'] ?? ''];
            $refreshed = SocialOAuthService::refresh($platform, $token);
            if ($refreshed !== $token) {
                $fields = self::tokenFields($refreshed);
                $saveToken = $pdo->prepare("UPDATE social_accounts SET access_token_encrypted = ?, refresh_token_encrypted = ?,
                    token_expires_at = ?, scopes = ?, status = 'connected', updated_at = NOW() WHERE id = ? AND access_token_encrypted = ?");
                $saveToken->execute([...$fields, $id, $blob]);
                if (!$saveToken->rowCount()) throw new SocialOAuthException('Connection changed during sync. Try again.', 409);
                $blob = $fields[0];
            }
            $profile = SocialOAuthService::profile($platform, $account['platform_account_id'], $refreshed);
            if ($profile['id'] !== $account['platform_account_id']) {
                throw new SocialOAuthException('The platform returned a different account. Reconnect this account.', 409);
            }
        } catch (SocialOAuthException $error) {
            if ($error->getCode() === 409) {
                $pdo->prepare("UPDATE social_accounts SET status = 'expired', refresh_token_encrypted = NULL, updated_at = NOW()
                                WHERE id = ? AND access_token_encrypted = ?")
                    ->execute([$id, $blob]);
            }
            self::logSync($id, $platform, $error->getMessage());
            throw $error;
        }
        $pdo->beginTransaction();
        try {
            $update = $pdo->prepare("UPDATE social_accounts SET account_name = ?, handle = ?, profile_image_url = ?, followers_count = ?,
                following_count = ?, posts_count = ?, video_views_count = ?, status = 'connected', last_synced_at = NOW(), updated_at = NOW()
                WHERE id = ? AND access_token_encrypted = ? RETURNING last_synced_at");
            $update->execute([...self::profileFields($profile), $id, $blob]);
            $time = $update->fetchColumn();
            if (!$time) throw new SocialOAuthException('Connection changed during sync. Try again.', 409);
            self::recordSnapshot($id);
            self::logSync($id, $platform, null);
            $pdo->commit();
        } catch (Throwable $error) {
            $pdo->rollBack();
            throw $error;
        }
        ActivityLog::log($adminId, 'account.sync', 'social_account', $id, 'Synchronized an account profile via ' . $platform);
        return $time;
    }

    private static function profileFields(array $profile): array
    {
        return [$profile['name'], $profile['handle'], $profile['avatar'], $profile['followers'], $profile['following'], $profile['posts'], $profile['video_views']];
    }

    private static function recordSnapshot(int $id): void
    {
        db()->prepare('INSERT INTO social_account_snapshots (account_id, synced_at, followers_count, following_count, posts_count, video_views_count)
            SELECT id, last_synced_at, followers_count, following_count, posts_count, video_views_count FROM social_accounts WHERE id = ?
            ON CONFLICT (account_id, synced_at) DO NOTHING')->execute([$id]);
    }

    private static function tokenFields(array $token): array
    {
        return [SocialApiService::encryptToken($token['access']), $token['refresh'] ? SocialApiService::encryptToken($token['refresh']) : null,
            $token['expires'] ? gmdate('c', $token['expires']) : null, $token['scopes']];
    }

    private static function logSync(int $id, string $platform, ?string $error): void
    {
        db()->prepare('INSERT INTO sync_logs (account_id, platform, status, records_synced, error_message, finished_at)
                       VALUES (?, ?, ?, ?, ?, NOW())')->execute([$id, $platform, $error ? 'failed' : 'success', $error ? 0 : 1, $error]);
    }
}
