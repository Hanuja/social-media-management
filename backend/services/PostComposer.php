<?php

declare(strict_types=1);

require_once __DIR__ . '/../models/ActivityLog.php';
require_once __DIR__ . '/../helpers/post-media.php';

final class PostComposerError extends RuntimeException
{
    public function __construct(string $message, int $status, public readonly array $errors = [])
    {
        parent::__construct($message, $status);
    }
}

final class PostComposer
{
    public const REVIEWERS = ['admin', 'super_admin'];
    public const WRITERS = ['editor', ...self::REVIEWERS];

    private const TEXT_LIMITS = ['title' => 255, 'content' => 10000, 'description' => 10000, 'location' => 255];
    private const EDITABLE = ['draft', 'rejected'];
    private const WRITE_FIELDS = [
        'title', 'content', 'caption', 'description', 'hashtags', 'mentions', 'location', 'media', 'media_url',
        'campaign_id', 'account_id', 'targets', 'status', 'scheduled_for',
    ];
    private const TARGETS_SQL = "(SELECT jsonb_agg(jsonb_build_object(
        'account_id', t.account_id, 'platform', ta.platform, 'account_name', ta.account_name, 'handle', ta.handle,
        'account_status', ta.status, 'caption', t.caption, 'description', t.description, 'hashtags', t.hashtags,
        'mentions', t.mentions, 'location', t.location, 'status', t.status, 'external_id', t.external_id,
        'external_url', t.external_url, 'error_message', t.error_message, 'updated_at', t.updated_at)
        ORDER BY (t.account_id = p.account_id) DESC NULLS LAST, t.account_id)
        FROM post_targets t JOIN social_accounts ta ON ta.id = t.account_id WHERE t.post_id = p.id) AS targets";
    private const APPROVALS_SQL = "(SELECT jsonb_agg(jsonb_build_object(
        'id', pa.id, 'post_id', pa.post_id, 'reviewer_id', pa.reviewer_id, 'admin_id', pa.reviewer_id,
        'action', pa.action, 'comment', pa.comment, 'admin_name', reviewer.name, 'created_at', pa.created_at)
        ORDER BY pa.created_at DESC, pa.id DESC)
        FROM post_approvals pa LEFT JOIN admins reviewer ON reviewer.id = pa.reviewer_id
        WHERE pa.post_id = p.id) AS approvals";
    private const SCHEDULES_SQL = "(SELECT jsonb_agg(jsonb_build_object(
        'id', s.id, 'scheduled_for', s.scheduled_for, 'status', s.status) ORDER BY s.scheduled_for, s.id)
        FROM scheduled_posts s WHERE s.post_id = p.id) AS schedules";
    private const POST_FIELDS = 'p.*, p.content AS caption, a.account_name, a.platform, a.handle,
        ad.name AS author_name, c.name AS campaign_name';
    private const POST_FROM = ' FROM social_posts p
        LEFT JOIN social_accounts a ON a.id = p.account_id
        LEFT JOIN admins ad ON ad.id = p.author_id
        LEFT JOIN campaigns c ON c.id = p.campaign_id';

    public static function handle(callable $handler): mixed
    {
        try {
            return $handler();
        } catch (PostComposerError $error) {
            error_response($error->getMessage(), $error->getCode(), $error->errors);
        }
    }

    public static function request(): array
    {
        $raw = file_get_contents('php://input');
        $type = strtolower($_SERVER['CONTENT_TYPE'] ?? '');
        $body = [];
        if ($raw !== false && $raw !== '' && (str_contains($type, 'json') || str_starts_with(ltrim($raw), '{') || str_starts_with(ltrim($raw), '['))) {
            $decoded = json_decode($raw, false, 32);
            if (!$decoded instanceof stdClass) self::invalid('body', 'must be a JSON object');
            $body = (array) $decoded;
        }
        return array_replace($_POST, $_GET, $body);
    }

    public static function id(mixed $value, string $field): int
    {
        $id = is_int($value) || is_string($value)
            ? filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2147483647]]) : false;
        if ($id === false) self::invalid($field, 'must be a positive integer ID');
        return $id;
    }

    public static function listing(array $query): array
    {
        $page = max(1, min(2147483647, self::queryInt($query['page'] ?? null, 1)));
        $limit = max(1, min(100, self::queryInt($query['limit'] ?? null, 20)));
        $status = self::text($query['status'] ?? '', 'status', 40);
        $platform = self::text($query['platform'] ?? '', 'platform', 40);
        $q = self::text($query['q'] ?? '', 'q', 200);
        $where = ['TRUE'];
        $args = [];
        if ($status !== '' && $status !== 'all') { $where[] = 'p.status = ?'; $args[] = $status; }
        if ($platform !== '') {
            $where[] = '(a.platform = ? OR EXISTS (SELECT 1 FROM post_targets pt
                JOIN social_accounts sa ON sa.id = pt.account_id WHERE pt.post_id = p.id AND sa.platform = ?))';
            array_push($args, $platform, $platform);
        }
        if (isset($query['campaign_id']) && $query['campaign_id'] !== '') {
            $where[] = 'p.campaign_id = ?';
            $args[] = self::id($query['campaign_id'], 'campaign_id');
        }
        if ($q !== '') {
            $where[] = '(p.title ILIKE ? OR p.content ILIKE ? OR p.description ILIKE ?)';
            array_push($args, "%$q%", "%$q%", "%$q%");
        }
        $whereSql = ' WHERE ' . implode(' AND ', $where);
        $count = self::statement(db(), 'SELECT COUNT(*) FROM social_posts p LEFT JOIN social_accounts a ON a.id = p.account_id' . $whereSql, $args);
        $rows = self::statement(db(), 'SELECT ' . self::POST_FIELDS . ', ' . self::TARGETS_SQL . self::POST_FROM
            . $whereSql . ' ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?', [...$args, $limit, ($page - 1) * $limit]);
        return ['items' => array_map([self::class, 'decodePost'], $rows->fetchAll()),
            'total' => (int) $count->fetchColumn(), 'page' => $page, 'limit' => $limit];
    }

    public static function detail(int $id): array
    {
        $post = self::statement(db(), 'SELECT ' . implode(', ', [self::POST_FIELDS, self::TARGETS_SQL,
            self::APPROVALS_SQL, self::SCHEDULES_SQL]) . self::POST_FROM . ' WHERE p.id = ?', [$id])->fetch();
        if (!$post) throw new PostComposerError('Post not found', 404);
        return self::decodePost($post);
    }

    public static function approvalListing(mixed $filter): array
    {
        $filter = self::text($filter, 'status', 40);
        $all = $filter === 'all';
        if (!$all && !in_array($filter, ['draft', 'pending', 'approved', 'rejected', 'published', 'partial'], true)) {
            self::invalid('status', 'invalid approval filter');
        }
        $rows = self::statement(db(), 'SELECT ' . self::POST_FIELDS . ', ad.email AS author_email,
            p.created_at AS submitted_at, ' . self::TARGETS_SQL . ', ' . self::APPROVALS_SQL . self::POST_FROM
            . ($all ? '' : ' WHERE p.status = ?') . ' ORDER BY p.updated_at DESC, p.id DESC LIMIT 200', $all ? [] : [$filter]);
        return array_map([self::class, 'decodePost'], $rows->fetchAll());
    }

    public static function create(array $admin, array $data): int
    {
        return self::transaction(static function (PDO $pdo) use ($admin, $data): int {
            $status = $data['status'] ?? 'draft';
            if (!in_array($status, ['draft', 'pending'], true)) self::invalid('status', 'must be draft or pending');
            $fields = self::fields($data);
            $targets = self::targets($data, []);
            self::validateReferences($pdo, $fields['campaign_id'], $targets);
            if ($status === 'pending') self::validateSubmission($fields, $targets);
            $schedule = self::scheduleTime($data['scheduled_for'] ?? null);
            $id = (int) self::statement($pdo, 'INSERT INTO social_posts
                (title, content, description, location, hashtags, mentions, media, media_url, campaign_id, account_id, status, author_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
                [...self::fieldParams($fields), array_key_first($targets), $status, (int) $admin['id']])->fetchColumn();
            self::saveTargets($pdo, $id, $targets, []);
            if ($schedule !== null) self::saveSchedule($pdo, $id, $schedule);
            ActivityLog::log((int) $admin['id'], 'post.create', 'post', $id, "Created post \"{$fields['title']}\"");
            return $id;
        });
    }

    public static function update(array $admin, int $id, array $data): void
    {
        self::transaction(static function (PDO $pdo) use ($admin, $id, $data): void {
            $post = self::lockPost($pdo, $id);
            self::verifyAuthor($admin, $post);
            $data = array_intersect_key($data, array_flip(self::WRITE_FIELDS));
            $current = $post['status'];
            $withdraw = $current === 'pending' && $data === ['status' => 'draft'];
            if (!$withdraw && !in_array($current, self::EDITABLE, true)) {
                throw new PostComposerError('Only drafts or rejected posts can be edited; withdraw a pending post first', 409);
            }
            if (!$data) self::invalid('post', 'nothing to update');
            $previous = self::lockUnsentTargets($pdo, $id);
            if ($withdraw) {
                self::statement($pdo, "UPDATE social_posts SET status = 'draft', updated_at = NOW() WHERE id = ?", [$id]);
            } else {
                $status = array_key_exists('status', $data) ? $data['status'] : $current;
                if (!in_array($status, [$current, 'draft', 'pending'], true)) self::invalid('status', 'invalid status transition');
                $fields = self::fields($data, $post);
                $targets = self::targets($data, $previous, $post['account_id']);
                self::validateReferences($pdo, $fields['campaign_id'], $targets);
                if ($status === 'pending') self::validateSubmission($fields, $targets);
                self::statement($pdo, 'UPDATE social_posts SET title = ?, content = ?, description = ?, location = ?,
                    hashtags = ?, mentions = ?, media = ?, media_url = ?, campaign_id = ?, account_id = ?,
                    status = ?, updated_at = NOW() WHERE id = ?',
                    [...self::fieldParams($fields), array_key_first($targets), $status, $id]);
                if ($targets !== $previous) self::saveTargets($pdo, $id, $targets, $previous);
                if (array_key_exists('scheduled_for', $data)) self::saveSchedule($pdo, $id, self::scheduleTime($data['scheduled_for']));
            }
            ActivityLog::log((int) $admin['id'], 'post.update', 'post', $id, "Updated post #$id");
        });
    }

    public static function delete(array $admin, int $id): void
    {
        self::transaction(static function (PDO $pdo) use ($admin, $id): void {
            $post = self::lockPost($pdo, $id);
            self::verifyAuthor($admin, $post);
            if (!in_array($post['status'], self::EDITABLE, true)) {
                throw new PostComposerError('Only drafts or rejected posts can be deleted', 409);
            }
            self::lockUnsentTargets($pdo, $id);
            self::statement($pdo, 'DELETE FROM social_posts WHERE id = ?', [$id]);
            ActivityLog::log((int) $admin['id'], 'post.delete', 'post', $id, "Deleted post \"{$post['title']}\"");
        });
    }

    public static function review(array $admin, array $data): array
    {
        $id = self::id($data['post_id'] ?? null, 'post_id');
        $action = $data['action'] ?? null;
        if (!in_array($action, ['approved', 'rejected'], true)) self::invalid('action', 'must be approved or rejected');
        $comment = self::text($data['comment'] ?? '', 'comment', 2000);

        return self::transaction(static function (PDO $pdo) use ($admin, $id, $action, $comment): array {
            $post = self::statement($pdo, "UPDATE social_posts SET status = ?, updated_at = NOW()
                WHERE id = ? AND status = 'pending' RETURNING title, author_id", [$action, $id])->fetch();
            if (!$post) {
                self::lockPost($pdo, $id); // Distinguish a missing post from a conflicting decision/withdrawal.
                throw new PostComposerError('Post is not pending approval', 409);
            }
            $reviewerId = (int) $admin['id'];
            self::statement($pdo, 'INSERT INTO post_approvals (post_id, reviewer_id, action, comment) VALUES (?, ?, ?, ?)',
                [$id, $reviewerId, $action, $comment]);
            ActivityLog::log($reviewerId, "post.$action", 'post', $id, ucfirst($action) . " post \"{$post['title']}\""
                . ($comment !== '' ? " — $comment" : ''));
            if ($post['author_id'] !== null && (int) $post['author_id'] !== $reviewerId
                && $pdo->query("SELECT value FROM app_settings WHERE key = 'notify_approvals'")->fetchColumn() !== 'false') {
                self::statement($pdo, 'INSERT INTO notifications (admin_id, type, title, message, link) VALUES (?, ?, ?, ?, ?)',
                    [(int) $post['author_id'], 'approval', "Post $action",
                        "Your post \"{$post['title']}\" was $action" . ($comment !== '' ? ": $comment" : '.'), '/approvals']);
            }
            return ['post_id' => $id, 'status' => $action];
        });
    }

    private static function transaction(callable $operation): mixed
    {
        $pdo = db();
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

    private static function statement(PDO $pdo, string $sql, array $args): PDOStatement
    {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($args);
        return $stmt;
    }

    private static function lockPost(PDO $pdo, int $id): array
    {
        $post = self::statement($pdo, 'SELECT * FROM social_posts WHERE id = ? FOR UPDATE', [$id])->fetch();
        if (!$post) throw new PostComposerError('Post not found', 404);
        return $post;
    }

    private static function verifyAuthor(array $admin, array $post): void
    {
        if (in_array($admin['role'], self::REVIEWERS, true)) return;
        if ($admin['role'] !== 'editor' || (int) $post['author_id'] !== (int) $admin['id']) {
            throw new PostComposerError('Insufficient permissions', 403);
        }
    }

    private static function lockUnsentTargets(PDO $pdo, int $id): array
    {
        // Lock after the post-state check; publishing is only eligible once the post is immutable.
        $rows = self::statement($pdo, 'SELECT account_id, caption, description, hashtags, mentions, location,
            status, external_id, external_url, error_message FROM post_targets WHERE post_id = ? ORDER BY account_id FOR UPDATE', [$id]);
        $targets = [];
        foreach ($rows->fetchAll() as $row) {
            if ($row['status'] !== 'ready' || $row['external_id'] !== null || $row['external_url'] !== null || $row['error_message'] !== null) {
                throw new PostComposerError('Delivery has already started for this post', 409);
            }
            $targets[(int) $row['account_id']] = [
                'caption' => $row['caption'], 'description' => $row['description'],
                'hashtags' => $row['hashtags'] === null ? null : self::decodeList($row['hashtags']),
                'mentions' => $row['mentions'] === null ? null : self::decodeList($row['mentions']), 'location' => $row['location'],
            ];
        }
        if (self::statement($pdo, 'SELECT 1 FROM published_posts WHERE post_id = ? LIMIT 1', [$id])->fetchColumn()) {
            throw new PostComposerError('Delivery has already started for this post', 409);
        }
        return $targets;
    }

    private static function fields(array $data, array $post = []): array
    {
        if (array_key_exists('caption', $data)) $data['content'] = $data['caption'];
        $fields = [];
        foreach (self::TEXT_LIMITS as $key => $limit) {
            $fields[$key] = array_key_exists($key, $data) ? self::text($data[$key], $key, $limit) : ($post[$key] ?? '');
        }
        foreach (['hashtags', 'mentions'] as $key) {
            $fields[$key] = array_key_exists($key, $data) ? self::strings($data[$key], $key) : self::decodeList($post[$key] ?? null);
        }
        $media = self::decodeList($post['media'] ?? null);
        $legacy = $post['media_url'] ?? null;
        if (array_key_exists('media', $data)) {
            $media = [];
            foreach (self::listInput($data['media'], 'media', 10) as $index => $entry) {
                $field = "media.$index";
                $media[] = self::mediaEntry(self::object($entry, $field), $field);
            }
            $legacy = null;
        } elseif (array_key_exists('media_url', $data)) {
            $legacy = null;
            $media = $data['media_url'] === null || $data['media_url'] === '' ? []
                : [self::mediaEntry(['url' => $data['media_url']], 'media_url', true)];
        } elseif (!$media && $legacy !== null && ($asset = self::resolveMedia($legacy, true)) !== null) {
            // Promote verified legacy local uploads when a draft is next saved or submitted.
            $media = [$asset];
        }
        $fields['media'] = $media;
        $fields['media_url'] = $media[0]['url'] ?? $legacy;
        $fields['campaign_id'] = array_key_exists('campaign_id', $data) ? self::optionalId($data['campaign_id'], 'campaign_id')
            : ($post['campaign_id'] ?? null);
        return $fields;
    }

    private static function fieldParams(array $fields): array
    {
        return [$fields['title'], $fields['content'], $fields['description'], $fields['location'], self::encode($fields['hashtags']),
            self::encode($fields['mentions']), self::encode($fields['media']), $fields['media_url'], $fields['campaign_id']];
    }

    private static function targets(array $data, array $previous, int|string|null $primary = null): array
    {
        $empty = ['caption' => null, 'description' => null, 'hashtags' => null, 'mentions' => null, 'location' => null];
        if (!array_key_exists('targets', $data)) {
            if (array_key_exists('account_id', $data)) {
                $id = self::optionalId($data['account_id'], 'account_id');
                return $id === null ? [] : [$id => $previous[$id] ?? $empty];
            }
            if ($primary !== null) return [(int) $primary => $previous[$primary] ?? $empty] + $previous;
            return $previous;
        }
        $targets = [];
        foreach (self::listInput($data['targets'], 'targets', 20) as $index => $entry) {
            $field = "targets.$index";
            $entry = self::object($entry, $field);
            $id = self::id($entry['account_id'] ?? null, "$field.account_id");
            $override = $empty;
            foreach (['caption' => 10000, 'description' => 10000, 'location' => 255] as $key => $limit) {
                if (isset($entry[$key])) $override[$key] = self::text($entry[$key], "$field.$key", $limit);
            }
            foreach (['hashtags', 'mentions'] as $key) {
                if (isset($entry[$key])) $override[$key] = self::strings($entry[$key], "$field.$key");
            }
            $targets[$id] ??= $override;
        }
        return $targets;
    }

    private static function validateReferences(PDO $pdo, int|string|null $campaign, array $targets): void
    {
        if ($campaign !== null && !self::statement($pdo, 'SELECT id FROM campaigns WHERE id = ? FOR KEY SHARE', [$campaign])->fetchColumn()) {
            self::invalid('campaign_id', 'campaign not found');
        }
        if (!$targets) return;
        $ids = array_keys($targets);
        $placeholders = implode(', ', array_fill(0, count($ids), '?'));
        $rows = self::statement($pdo, "SELECT id FROM social_accounts WHERE id IN ($placeholders) ORDER BY id FOR KEY SHARE", $ids);
        if (count($rows->fetchAll()) !== count($ids)) self::invalid('targets', 'one or more accounts were not found');
    }

    private static function saveTargets(PDO $pdo, int $id, array $targets, array $previous): void
    {
        $delete = $pdo->prepare('DELETE FROM post_targets WHERE post_id = ? AND account_id = ?');
        foreach (array_diff_key($previous, $targets) as $accountId => $_) $delete->execute([$id, $accountId]);
        $save = $pdo->prepare('INSERT INTO post_targets (post_id, account_id, caption, description, hashtags, mentions, location)
            VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (post_id, account_id) DO UPDATE
            SET caption = EXCLUDED.caption, description = EXCLUDED.description, hashtags = EXCLUDED.hashtags,
                mentions = EXCLUDED.mentions, location = EXCLUDED.location, updated_at = NOW()');
        foreach ($targets as $accountId => $target) {
            if (($previous[$accountId] ?? null) === $target) continue;
            $save->execute([$id, $accountId, $target['caption'], $target['description'],
                self::encode($target['hashtags']), self::encode($target['mentions']), $target['location']]);
        }
    }

    private static function validateSubmission(array $fields, array $targets): void
    {
        if (!$targets) self::invalid('targets', 'at least one account is required to submit');
        if ($fields['media']) return;
        foreach ($targets as $id => $overrides) {
            if (trim($overrides['caption'] ?? $fields['content']) === '' && trim($overrides['description'] ?? $fields['description']) === '') {
                self::invalid('caption', "account $id needs a caption, description or media");
            }
        }
    }

    private static function scheduleTime(mixed $value): ?string
    {
        if ($value === null || $value === '') return null;
        $value = self::text($value, 'scheduled_for', 40);
        if (!preg_match('/\A(?!0000)[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:\.[0-9]{1,6})?)?(?:Z|[+-](?:(?:0[0-9]|1[0-3]):?[0-5][0-9]|14:?00))?\z/', $value)) {
            self::invalid('scheduled_for', 'must be a valid ISO 8601 datetime');
        }
        try {
            $time = new DateTimeImmutable($value, new DateTimeZone('UTC'));
        } catch (Exception) {
            self::invalid('scheduled_for', 'must be a valid ISO 8601 datetime');
        }
        $errors = DateTimeImmutable::getLastErrors();
        if (($errors['warning_count'] ?? 0) || ($errors['error_count'] ?? 0)) {
            self::invalid('scheduled_for', 'must be a valid ISO 8601 datetime');
        }
        return $time->format('Y-m-d\TH:i:s.uP');
    }

    private static function saveSchedule(PDO $pdo, int $id, ?string $time): void
    {
        if ($time === null) {
            self::statement($pdo, "UPDATE scheduled_posts SET status = 'cancelled', updated_at = NOW()
                WHERE post_id = ? AND status = 'scheduled'", [$id]);
            return;
        }
        $existing = self::statement($pdo, "SELECT id FROM scheduled_posts WHERE post_id = ? AND status = 'scheduled'
            ORDER BY id DESC LIMIT 1 FOR UPDATE", [$id])->fetchColumn();
        if ($existing) {
            self::statement($pdo, 'UPDATE scheduled_posts SET scheduled_for = ?, updated_at = NOW() WHERE id = ?', [$time, $existing]);
        } else {
            self::statement($pdo, "INSERT INTO scheduled_posts (post_id, scheduled_for, status) VALUES (?, ?, 'scheduled')", [$id, $time]);
        }
    }

    private static function resolveMedia(string $url, bool $legacy): ?array
    {
        if ($legacy && preg_match('#\A/(?:[A-Za-z0-9_.-]+/)*uploads/([a-f0-9]{32}\.[a-z]+)\z#', $url, $match)) {
            $url = '/api/uploads/media?file=' . $match[1];
        }
        $asset = post_media_from_url($url);
        if (!$asset || is_link($asset['path']) || !is_readable($asset['path'])) return null;
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        if (@$finfo->file($asset['path']) !== $asset['mime']) return null;
        return ['url' => $url, 'mime' => $asset['mime'], 'name' => basename($asset['path'])];
    }

    private static function mediaEntry(array $entry, string $field, bool $legacy = false): array
    {
        $urlField = $legacy ? $field : "$field.url";
        $url = self::text($entry['url'] ?? null, $urlField, 1000);
        $asset = self::resolveMedia($url, $legacy);
        if ($asset === null) self::invalid($urlField, 'must reference an existing supported upload');
        if (array_key_exists('mime', $entry) && $entry['mime'] !== $asset['mime']) self::invalid("$field.mime", 'does not match the uploaded file');
        if (isset($entry['name'])) {
            $name = self::text($entry['name'], "$field.name", 255);
            if (preg_match('/[\x00-\x1f\x7f]/', $name)) self::invalid("$field.name", 'must not contain control characters');
            if ($name !== '') $asset['name'] = $name;
        }
        return $asset;
    }

    private static function decodePost(array $post): array
    {
        foreach (['hashtags', 'mentions', 'media', 'targets', 'approvals', 'schedules'] as $key) {
            if (array_key_exists($key, $post)) $post[$key] = self::decodeList($post[$key]);
        }
        $post['media_url'] = $post['media'][0]['url'] ?? $post['media_url'];
        return $post;
    }

    private static function decodeList(?string $value): array
    {
        return $value === null ? [] : json_decode($value, true, 32, JSON_THROW_ON_ERROR);
    }

    private static function encode(?array $value): ?string
    {
        return $value === null ? null : json_encode($value, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }

    private static function optionalId(mixed $value, string $field): ?int
    {
        return $value === null || $value === '' ? null : self::id($value, $field);
    }

    private static function queryInt(mixed $value, int $default): int
    {
        if (!is_string($value) && !is_int($value)) return $default;
        $number = filter_var($value, FILTER_VALIDATE_INT);
        return $number === false ? $default : $number;
    }

    private static function text(mixed $value, string $field, int $limit): string
    {
        if (!is_string($value) || str_contains($value, "\0") || !mb_check_encoding($value, 'UTF-8')) {
            self::invalid($field, 'must be UTF-8 text');
        }
        $value = trim($value);
        if (mb_strlen($value, 'UTF-8') > $limit) self::invalid($field, "must be at most $limit characters");
        return $value;
    }

    private static function strings(mixed $value, string $field): array
    {
        $items = [];
        foreach (self::listInput($value, $field, 30) as $index => $item) {
            $item = self::text($item, "$field.$index", 100);
            if ($item === '') self::invalid("$field.$index", 'must not be blank');
            $items[] = $item;
        }
        return $items;
    }

    private static function listInput(mixed $value, string $field, int $limit): array
    {
        if (!is_array($value) || !array_is_list($value)) self::invalid($field, 'must be an array');
        if (count($value) > $limit) self::invalid($field, "must have at most $limit items");
        return $value;
    }

    private static function object(mixed $value, string $field): array
    {
        if ($value instanceof stdClass) return (array) $value;
        if (is_array($value) && !array_is_list($value)) return $value;
        self::invalid($field, 'must be an object');
    }

    private static function invalid(string $field, string $message): never
    {
        throw new PostComposerError('Validation failed', 422, [$field => $message]);
    }
}
