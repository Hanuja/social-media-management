<?php

declare(strict_types=1);

require_once __DIR__ . '/PostScheduleService.php';
require_once __DIR__ . '/PostPublishingService.php';

final class PostScheduleWorker
{
    // Same session advisory lock as PostPublishingService, including for manual publishes.
    // PostgreSQL allows that service to acquire the lock again on the same db() session.
    private const POST_LOCK_NAMESPACE = 20451;

    public static function run(): array
    {
        $pdo = db();
        $candidates = $pdo->query("SELECT s.id, s.post_id FROM scheduled_posts s
            JOIN social_posts p ON p.id = s.post_id WHERE s.auto_publish AND (s.status = 'running'
                OR (s.status = 'scheduled' AND (s.scheduled_for <= NOW() OR p.status <> 'approved')))
            ORDER BY (s.status = 'running') DESC, s.scheduled_for, s.id LIMIT 20")->fetchAll();
        $counts = [];
        foreach ($candidates as $candidate) {
            $status = self::process($pdo, (int) $candidate['id'], (int) $candidate['post_id']) ?? 'skipped';
            $counts[$status] = ($counts[$status] ?? 0) + 1;
        }
        return $counts;
    }

    private static function process(PDO $pdo, int $id, int $postId): ?string
    {
        $lockArgs = [self::POST_LOCK_NAMESPACE, $postId];
        $locked = PostScheduleService::statement($pdo, 'SELECT pg_try_advisory_lock(CAST(? AS integer), CAST(? AS integer))', $lockArgs)->fetchColumn();
        if (!$locked) return null;
        try {
            $job = PostScheduleService::transaction($pdo, static fn () => self::claim($pdo, $id, $postId));
            if ($job === null) return null;
            if (isset($job['status'])) return $job['status'];
            $interrupted = $job['interrupted'] ?? false;
            $reason = null;
            if (!$interrupted) {
                try {
                    PostPublishingService::publish($postId, $job['admin_id'], $job['account_ids'], false);
                } catch (DomainException $error) {
                    // Publisher preflight failed before any provider operation.
                    $reason = $error->getMessage();
                } catch (Throwable $error) {
                    error_log('Scheduled publication #' . $id . ' ended unexpectedly: ' . get_class($error));
                    $interrupted = true;
                }
            }
            return PostScheduleService::transaction($pdo, static fn () => self::finish($pdo, $id, $postId, 'running', $interrupted, $reason));
        } finally {
            PostScheduleService::statement($pdo, 'SELECT pg_advisory_unlock(CAST(? AS integer), CAST(? AS integer))', $lockArgs);
        }
    }

    private static function claim(PDO $pdo, int $id, int $postId): ?array
    {
        $post = PostScheduleService::lockPost($pdo, $postId);
        if (!$post) return null;
        $row = PostScheduleService::statement($pdo, 'SELECT status, auto_publish_enabled_by, scheduled_for <= clock_timestamp() AS due
            FROM scheduled_posts WHERE id = ? AND post_id = ? AND auto_publish FOR UPDATE', [$id, $postId])->fetch();
        if (!$row || !in_array($row['status'], ['scheduled', 'running'], true)) return null;
        // Obtaining the advisory lock proves the previous worker session no longer owns the job.
        if ($row['status'] === 'running') return ['interrupted' => true];
        if ($post['status'] !== 'approved') {
            return ['status' => self::finish($pdo, $id, $postId, 'scheduled', false, 'The post is no longer approved for automatic publishing.')];
        }
        if (!$row['due']) return null;
        $admin = PostScheduleService::statement($pdo, "SELECT id FROM admins WHERE id = ? AND is_active
            AND role IN ('admin', 'super_admin') FOR SHARE", [$row['auto_publish_enabled_by']])->fetchColumn();
        if ($admin === false) {
            return ['status' => self::close($pdo, $id, 'scheduled', 'failed', 'The admin who enabled automatic publishing is no longer authorized.')];
        }
        $accounts = PostScheduleService::eligibleAccountIds($pdo, $postId);
        if (!$accounts) {
            return ['status' => self::close($pdo, $id, 'scheduled', 'failed', 'No ready destinations have a connected live publishing account.')];
        }
        PostScheduleService::statement($pdo, "UPDATE scheduled_posts SET status = 'running', started_at = clock_timestamp(),
            updated_at = clock_timestamp() WHERE id = ? AND status = 'scheduled'", [$id]);
        return ['admin_id' => (int) $admin, 'account_ids' => $accounts];
    }

    private static function finish(PDO $pdo, int $id, int $postId, string $expected, bool $interrupted, ?string $reason): string
    {
        $post = PostScheduleService::lockPost($pdo, $postId);
        if ($interrupted) {
            // The publish step durably marks a target 'publishing' before sending. An interrupted send is ambiguous.
            $updated = PostScheduleService::statement($pdo, "UPDATE post_targets SET status = 'unknown', updated_at = NOW(),
                error_message = 'The scheduled request ended before confirmation. Check the platform before posting again.'
                WHERE post_id = ? AND status = 'publishing'", [$postId]);
            if ($updated->rowCount()) {
                PostScheduleService::statement($pdo, "UPDATE social_posts SET status = 'partial', updated_at = NOW()
                    WHERE id = ? AND status = 'approved'", [$postId]);
            }
        }
        $targets = PostScheduleService::statement($pdo, 'SELECT status, COUNT(*) AS total FROM post_targets WHERE post_id = ? GROUP BY status', [$postId])
            ->fetchAll(PDO::FETCH_KEY_PAIR);
        if ($post['status'] === 'published' || (!empty($targets['published']) && count($targets) === 1)) {
            return self::close($pdo, $id, $expected, 'published', null);
        }
        if (!empty($targets['unknown']) || !empty($targets['publishing'])) {
            return self::close($pdo, $id, $expected, 'unknown', 'Delivery could not be confirmed for at least one destination. Check the platform; no automatic retry will occur.');
        }
        if (!empty($targets['submitted'])) {
            return self::close($pdo, $id, $expected, 'submitted', 'A platform accepted a submission but has not confirmed publication. Review the destination on the post; it will not be retried automatically.');
        }
        if (!empty($targets['published'])) {
            return self::close($pdo, $id, $expected, 'partial', 'Some destinations were published. Review the remaining destinations on the post.');
        }
        $message = $reason ?? ($interrupted ? 'The scheduled attempt was interrupted and will not be retried. Review the destinations on the post.'
            : 'No destinations were published. Review the destination results on the post.');
        return self::close($pdo, $id, $expected, 'failed', $message);
    }

    private static function close(PDO $pdo, int $id, string $expected, string $status, ?string $message): string
    {
        $changed = PostScheduleService::statement($pdo, "UPDATE scheduled_posts SET status = ?, error_message = ?,
            finished_at = clock_timestamp(), updated_at = clock_timestamp(),
            published_at = CASE WHEN CAST(? AS text) = 'published' THEN clock_timestamp() ELSE NULL END
            WHERE id = ? AND auto_publish AND status = ?", [$status, $message, $status, $id, $expected]);
        if (!$changed->rowCount()) throw new RuntimeException('Schedule ownership was lost before finalization.');
        return $status;
    }
}
