<?php

declare(strict_types=1);

require_once __DIR__ . '/PostComposer.php';

final class PostScheduleService
{
    private const STATUSES = ['scheduled', 'running', 'published', 'cancelled', 'failed', 'partial', 'submitted', 'unknown'];
    private const READY = "t.status = 'ready' AND t.external_id IS NULL AND t.external_url IS NULL AND t.error_message IS NULL
        AND a.status = 'connected' AND NOT a.is_demo AND NULLIF(a.platform_account_id, '') IS NOT NULL
        AND NULLIF(a.access_token_encrypted, '') IS NOT NULL AND (a.token_expires_at IS NULL OR a.token_expires_at > NOW())
        AND a.platform IN ('facebook', 'instagram', 'linkedin', 'youtube')
        AND NOT EXISTS (SELECT 1 FROM published_posts pp WHERE pp.post_id = t.post_id
            AND (to_jsonb(pp)->>'account_id' = t.account_id::text
                OR (to_jsonb(pp)->>'account_id' IS NULL AND pp.platform = a.platform)))";
    private const COLUMNS = 's.id, s.id AS schedule_id, s.post_id, s.scheduled_for, s.status, s.auto_publish,
        s.error_message, s.started_at, COALESCE(s.finished_at, CASE WHEN s.status = \'published\' THEN s.updated_at END) AS finished_at,
        COALESCE(s.published_at, CASE WHEN s.status = \'published\' THEN s.updated_at END) AS published_at';

    public static function requireAdmin(array $admin): int
    {
        if (!in_array($admin['role'], PostComposer::REVIEWERS, true)) {
            throw new PostComposerError('Only admins can manage schedules', 403);
        }
        return (int) $admin['id'];
    }

    public static function listing(array $query): array
    {
        $page = self::queryInt($query['page'] ?? null, 1, 1000000);
        $limit = self::queryInt($query['limit'] ?? null, 500, 500);
        $status = $query['status'] ?? '';
        $where = ["s.status <> 'cancelled'"];
        $params = [];
        if ($status !== '' && $status !== 'all') {
            if (!in_array($status, self::STATUSES, true)) self::invalid('status', 'invalid schedule status');
            $where = ['s.status = ?'];
            $params[] = $status;
        }
        foreach (['from' => '>=', 'to' => '<='] as $key => $op) {
            $date = $query[$key] ?? '';
            if ($date === '') continue;
            if (!is_string($date) || !preg_match('/\A([0-9]{4})-([0-9]{2})-([0-9]{2})\z/', $date, $parts)
                || !checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1])) self::invalid($key, 'must be YYYY-MM-DD');
            $where[] = "(s.scheduled_for AT TIME ZONE 'UTC')::date $op CAST(? AS date)";
            $params[] = $date;
        }
        $pdo = db();
        $filter = ' WHERE ' . implode(' AND ', $where);
        $total = (int) self::statement($pdo, 'SELECT COUNT(*) FROM scheduled_posts s' . $filter, $params)->fetchColumn();
        $columns = self::COLUMNS . ', p.title, p.content, p.media_url, p.status AS post_status, a.account_name, a.platform, a.handle';
        $rows = self::statement($pdo, 'SELECT ' . $columns . ', (SELECT COUNT(*) FROM post_targets t
            JOIN social_accounts a ON a.id = t.account_id WHERE t.post_id = p.id AND ' . self::READY . ') AS eligible_destination_count
            FROM scheduled_posts s JOIN social_posts p ON p.id = s.post_id LEFT JOIN social_accounts a ON a.id = p.account_id'
            . $filter . ' ORDER BY s.scheduled_for, s.id LIMIT ? OFFSET ?', [...$params, $limit, ($page - 1) * $limit])->fetchAll();
        return ['items' => array_map([self::class, 'formatRow'], $rows), 'total' => $total, 'page' => $page, 'limit' => $limit];
    }

    public static function enableForPost(int $adminId, array $data): array
    {
        $postId = PostComposer::id($data['post_id'] ?? null, 'post_id');
        if (($data['auto_publish'] ?? null) !== true) self::invalid('auto_publish', 'must be explicitly true');
        $time = self::scheduleTime($data['scheduled_for'] ?? null, true);
        return self::transaction(db(), static function (PDO $pdo) use ($adminId, $postId, $time): array {
            $post = self::lockPost($pdo, $postId);
            if (!$post) throw new PostComposerError('Post not found', 404);
            self::assertCanEnable($pdo, $postId, $post['status'], null);
            self::assertFuture($pdo, $time);
            $id = self::statement($pdo, "SELECT id FROM scheduled_posts WHERE post_id = ? AND status = 'scheduled'
                AND NOT auto_publish ORDER BY id DESC LIMIT 1 FOR UPDATE", [$postId])->fetchColumn();
            if ($id === false) {
                $id = self::statement($pdo, 'INSERT INTO scheduled_posts (post_id, scheduled_for, auto_publish, auto_publish_enabled_by)
                    VALUES (?, ?, TRUE, ?) RETURNING id', [$postId, $time, $adminId])->fetchColumn();
            } else {
                self::statement($pdo, 'UPDATE scheduled_posts SET scheduled_for = ?, auto_publish = TRUE,
                    auto_publish_enabled_by = ?, updated_at = NOW() WHERE id = ?', [$time, $adminId, $id]);
            }
            ActivityLog::log($adminId, 'post.schedule.enable', 'scheduled_post', (int) $id, 'Enabled automatic publishing');
            return self::get($pdo, (int) $id);
        });
    }

    public static function update(int $adminId, array $data): array
    {
        $id = PostComposer::id($data['id'] ?? null, 'id');
        $changesMode = array_key_exists('auto_publish', $data);
        $changesTime = array_key_exists('scheduled_for', $data);
        if (!$changesMode && !$changesTime) self::invalid('schedule', 'nothing to update');
        if ($changesMode && !is_bool($data['auto_publish'])) self::invalid('auto_publish', 'must be a boolean');

        return self::transaction(db(), static function (PDO $pdo) use ($id, $adminId, $data, $changesMode, $changesTime): array {
            [$post, $schedule] = self::lockScheduledEntry($pdo, $id);
            $auto = $changesMode ? $data['auto_publish'] : $schedule['auto_publish'];
            $time = $changesTime ? self::scheduleTime($data['scheduled_for'], $auto) : $schedule['scheduled_for'];
            $enabledBy = $schedule['auto_publish_enabled_by'];
            if ($auto) {
                if ($changesMode) {
                    self::assertCanEnable($pdo, (int) $schedule['post_id'], $post['status'], $id);
                    $enabledBy = $adminId;
                } elseif ($post['status'] !== 'approved') {
                    throw new PostComposerError('Only approved posts can be scheduled for automatic publishing', 409);
                }
                self::assertFuture($pdo, $time);
            } else {
                $enabledBy = null;
            }
            self::statement($pdo, 'UPDATE scheduled_posts SET scheduled_for = ?, auto_publish = CAST(? AS boolean),
                auto_publish_enabled_by = ?, updated_at = NOW() WHERE id = ?', [$time, $auto ? 'true' : 'false', $enabledBy, $id]);
            $action = $changesMode ? ($auto ? 'post.schedule.enable' : 'post.schedule.disable') : 'post.reschedule';
            ActivityLog::log($adminId, $action, 'scheduled_post', $id, $auto ? 'Automatic publishing schedule saved' : 'Planning date saved');
            return self::get($pdo, $id);
        });
    }

    public static function cancel(int $adminId, array $data): array
    {
        $id = PostComposer::id($data['id'] ?? null, 'id');
        return self::transaction(db(), static function (PDO $pdo) use ($adminId, $id): array {
            self::lockScheduledEntry($pdo, $id);
            self::statement($pdo, "UPDATE scheduled_posts SET status = 'cancelled', finished_at = NOW(), updated_at = NOW() WHERE id = ?", [$id]);
            ActivityLog::log($adminId, 'post.unschedule', 'scheduled_post', $id, 'Cancelled schedule');
            return self::get($pdo, $id);
        });
    }

    public static function eligibleAccountIds(PDO $pdo, int $postId): array
    {
        $rows = self::statement($pdo, 'SELECT t.account_id FROM post_targets t JOIN social_accounts a ON a.id = t.account_id
            WHERE t.post_id = ? AND ' . self::READY . ' ORDER BY t.account_id', [$postId])->fetchAll(PDO::FETCH_COLUMN);
        return array_map('intval', $rows);
    }

    public static function lockPost(PDO $pdo, int $postId): array|false
    {
        return self::statement($pdo, 'SELECT status FROM social_posts WHERE id = ? FOR UPDATE', [$postId])->fetch();
    }

    public static function transaction(PDO $pdo, callable $operation): mixed
    {
        $pdo->beginTransaction();
        try {
            $value = $operation($pdo);
            $pdo->commit();
            return $value;
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }
    }

    public static function statement(PDO $pdo, string $sql, array $params): PDOStatement
    {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt;
    }

    private static function get(PDO $pdo, int $id): array
    {
        return self::formatRow(self::statement($pdo, 'SELECT ' . self::COLUMNS . ' FROM scheduled_posts s WHERE s.id = ?', [$id])->fetch());
    }

    private static function formatRow(array $row): array
    {
        $utc = new DateTimeZone('UTC');
        foreach (['scheduled_for', 'started_at', 'finished_at', 'published_at'] as $field) {
            if ($row[$field] !== null) {
                $row[$field] = (new DateTimeImmutable($row[$field]))->setTimezone($utc)->format('Y-m-d\TH:i:s.v\Z');
            }
        }
        return $row;
    }

    private static function lockScheduledEntry(PDO $pdo, int $id): array
    {
        // Always acquire the post row before the schedule row, like the worker and PostComposer.
        $postId = self::statement($pdo, 'SELECT post_id FROM scheduled_posts WHERE id = ?', [$id])->fetchColumn();
        $post = $postId === false ? false : self::lockPost($pdo, (int) $postId);
        $schedule = $post ? self::statement($pdo, 'SELECT * FROM scheduled_posts WHERE id = ? FOR UPDATE', [$id])->fetch() : false;
        if (!$schedule) throw new PostComposerError('Schedule entry not found', 404);
        if ($schedule['status'] !== 'scheduled') throw new PostComposerError('Only scheduled entries can be changed or cancelled', 409);
        return [$post, $schedule];
    }

    private static function assertCanEnable(PDO $pdo, int $postId, string $status, ?int $except): void
    {
        if ($status !== 'approved') throw new PostComposerError('Only approved posts can be scheduled for automatic publishing', 409);
        $active = self::statement($pdo, "SELECT id FROM scheduled_posts WHERE post_id = ? AND auto_publish
            AND status IN ('scheduled', 'running') AND id <> ? LIMIT 1", [$postId, $except ?? 0])->fetchColumn();
        if ($active !== false) throw new PostComposerError('This post already has an automatic publishing schedule', 409);
        if (!self::eligibleAccountIds($pdo, $postId)) throw new PostComposerError('No ready destinations have a connected live publishing account', 409);
    }

    private static function assertFuture(PDO $pdo, string $time): void
    {
        if (!self::statement($pdo, 'SELECT CAST(? AS timestamptz) > clock_timestamp()', [$time])->fetchColumn()) {
            self::invalid('scheduled_for', 'must be in the future for automatic publishing');
        }
    }

    private static function scheduleTime(mixed $value, bool $requireOffset): string
    {
        if (!is_string($value) || !preg_match('/\A(?!0000)[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:\.[0-9]{1,6})?)?(Z|[+-](?:(?:0[0-9]|1[0-3]):?[0-5][0-9]|14:?00))?\z/', $value, $match)
            || ($requireOffset && empty($match[1]))) self::invalid('scheduled_for', $requireOffset
                ? 'must be an ISO 8601 datetime with a UTC offset' : 'must be a valid ISO 8601 datetime');
        try {
            $utc = new DateTimeZone('UTC');
            $time = new DateTimeImmutable($value, $utc);
        } catch (Exception) {
            self::invalid('scheduled_for', 'must be a valid datetime');
        }
        $errors = DateTimeImmutable::getLastErrors();
        $time = $time->setTimezone($utc);
        $year = (int) $time->format('Y');
        if (($errors['warning_count'] ?? 0) || ($errors['error_count'] ?? 0) || $year < 1 || $year > 9999) {
            self::invalid('scheduled_for', 'must be a valid datetime');
        }
        return $time->format('Y-m-d\TH:i:s.u\Z');
    }

    private static function queryInt(mixed $value, int $default, int $max): int
    {
        $parsed = is_string($value) || is_int($value) ? filter_var($value, FILTER_VALIDATE_INT) : false;
        return $parsed === false ? $default : max(1, min($max, $parsed));
    }

    private static function invalid(string $field, string $message): never
    {
        throw new PostComposerError('Validation failed', 422, [$field => $message]);
    }
}
