<?php

declare(strict_types=1);

require_once __DIR__ . '/../middleware/role-middleware.php';

final class EngagementInbox
{
    private const TRIAGERS = ['super_admin', 'admin', 'editor'];
    private const IMPORTERS = ['super_admin', 'admin'];
    private const STATES = [
        'comments' => ['pending', 'reviewed', 'resolved'],
        'messages' => ['unread', 'read', 'resolved'],
    ];
    private const MAX_CSV_BYTES = 262144;
    private const MAX_CSV_ROWS = 100;
    private const CSV_HEADER = ['external_id', 'author_name', 'content', 'occurred_at'];
    // One RFC 4180-style field at a time; quoted fields can span lines.
    private const CSV_FIELD = '/\G(?:"((?:[^"]++|"")*+)"|([^",\r\n]*))(\r\n|\n|\r|,|\z)/';

    public static function serve(string $kind, string $action): never
    {
        header('Cache-Control: no-store');
        $method = match ($action) {
            'list' => 'GET',
            'item' => 'PATCH',
            'import' => 'POST',
        };
        $roles = match ($action) {
            'list' => $kind === 'comments' ? [...self::TRIAGERS, 'viewer'] : self::TRIAGERS,
            'item' => self::TRIAGERS,
            'import' => self::IMPORTERS,
        };
        $admin = require_role($roles);
        if ($_SERVER['REQUEST_METHOD'] !== $method) {
            header('Allow: ' . $method);
            error_response('Method not allowed', 405);
        }

        try {
            match ($action) {
                'list' => self::listItems($kind, $admin),
                'item' => self::updateStatus($kind, (int) $admin['id']),
                'import' => self::importItems($kind, (int) $admin['id']),
            };
        } catch (PDOException $e) {
            // Do not surface or log database details that may contain inbox content.
            if ($e->getCode() === '42P01') {
                error_response('The local engagement inbox is not installed. Apply migration 007_engagement_inbox.sql.', 503);
            }
            error_log('Engagement inbox database error (SQLSTATE ' . $e->getCode() . ')');
            error_response('Could not access the local engagement inbox.', 500);
        }
    }

    private static function listItems(string $kind, array $admin): never
    {
        $page = self::positiveInt($_GET['page'] ?? 1, 'page', 1000000);
        $limit = self::positiveInt($_GET['limit'] ?? 20, 'limit', 100);
        $accountId = isset($_GET['account_id']) ? self::positiveInt($_GET['account_id'], 'account_id') : null;
        $platform = self::queryString('platform', 50);
        if ($platform !== '' && !preg_match('/\A[a-z0-9_-]+\z/', $platform)) {
            error_response('Invalid platform filter.', 422);
        }
        $status = self::queryString('status', 16);
        if ($status !== '' && !in_array($status, self::STATES[$kind], true)) {
            error_response('Invalid status filter.', 422);
        }
        $q = self::queryString('q', 120);

        $where = ['i.kind = ?', 'NOT a.is_demo'];
        $params = [$kind];
        foreach (['i.account_id' => $accountId, 'a.platform' => $platform, 'i.status' => $status] as $column => $value) {
            if ($value !== '' && $value !== null) {
                $where[] = "$column = ?";
                $params[] = $value;
            }
        }
        if ($q !== '') {
            $where[] = '(strpos(lower(i.author_name), lower(?)) > 0 OR strpos(lower(i.content), lower(?)) > 0)';
            array_push($params, $q, $q);
        }
        $from = ' FROM engagement_inbox i JOIN social_accounts a ON a.id = i.account_id WHERE ' . implode(' AND ', $where);
        $count = db()->prepare('SELECT count(*)' . $from);
        $count->execute($params);
        $items = db()->prepare('SELECT i.id, i.account_id, a.platform, a.account_name, a.handle,
            i.source, i.external_id, i.author_name, i.content, i.status, i.occurred_at, i.imported_at, i.triaged_at'
            . $from . ' ORDER BY i.occurred_at DESC, i.id DESC LIMIT ? OFFSET ?');
        $items->execute([...$params, $limit, ($page - 1) * $limit]);
        $accounts = db()->query('SELECT id, platform, account_name, handle FROM social_accounts
            WHERE NOT is_demo ORDER BY platform, account_name, id')->fetchAll();

        success_response('Engagement items retrieved', [
            'items' => array_map(static function (array $item): array {
                foreach (['occurred_at', 'imported_at', 'triaged_at'] as $field) {
                    if ($item[$field] !== null) $item[$field] = (new DateTimeImmutable($item[$field]))->format(DATE_ATOM);
                }
                return $item;
            }, $items->fetchAll()),
            'total' => (int) $count->fetchColumn(),
            'page' => $page,
            'limit' => $limit,
            'accounts' => $accounts,
            'statuses' => self::STATES[$kind],
            'capabilities' => [
                'can_triage' => has_role($admin, self::TRIAGERS),
                'can_import_csv' => has_role($admin, self::IMPORTERS),
                'provider_sync' => false,
                'outbound_reply' => false,
            ],
            'note' => 'This queue shows local CSV imports only. Triage is shared here and does not change anything on the platform. Provider sync and outbound replies are not configured.',
        ]);
    }

    private static function updateStatus(string $kind, int $adminId): never
    {
        $id = self::positiveInt($_GET['id'] ?? null, 'id');
        $status = self::jsonBody(1024)['status'] ?? null;
        if (!in_array($status, self::STATES[$kind], true)) {
            error_response('Invalid triage status.', 422, ['status' => 'Use ' . implode(', ', self::STATES[$kind]) . '.']);
        }
        $update = db()->prepare('UPDATE engagement_inbox i SET status = ?,
                triaged_at = CASE WHEN i.status <> ? THEN NOW() ELSE i.triaged_at END,
                triaged_by = CASE WHEN i.status <> ? THEN ? ELSE i.triaged_by END
            FROM social_accounts a WHERE i.id = ? AND i.kind = ? AND a.id = i.account_id AND NOT a.is_demo
            RETURNING i.id, i.status');
        $update->execute([$status, $status, $status, $adminId, $id, $kind]);
        $item = $update->fetch();
        if (!$item) error_response('Engagement item not found.', 404);
        success_response('Local triage status updated', $item);
    }

    private static function importItems(string $kind, int $adminId): never
    {
        $body = self::jsonBody(self::MAX_CSV_BYTES * 6 + 1024);
        $accountId = self::positiveInt($body['account_id'] ?? null, 'account_id');
        $csv = $body['csv'] ?? null;
        if (!is_string($csv) || $csv === '') error_response('CSV text is required.', 422);
        if (strlen($csv) > self::MAX_CSV_BYTES) error_response('CSV exceeds 256 KiB.', 413);
        $rows = self::parseCsv($csv);

        $pdo = db();
        $pdo->beginTransaction();
        try {
            $account = $pdo->prepare('SELECT id FROM social_accounts WHERE id = ? AND NOT is_demo FOR SHARE');
            $account->execute([$accountId]);
            if (!$account->fetchColumn()) {
                $pdo->rollBack();
                error_response('Select an existing non-demo social account.', 422);
            }
            $insert = $pdo->prepare("INSERT INTO engagement_inbox
                (kind, account_id, source, external_id, author_name, content, occurred_at, status, imported_by)
                VALUES (?, ?, 'admin_csv', ?, ?, ?, ?, ?, ?)
                ON CONFLICT (kind, account_id, source, external_id) DO NOTHING");
            $imported = 0;
            foreach ($rows as $row) {
                $insert->execute([$kind, $accountId, ...$row, self::STATES[$kind][0], $adminId]);
                $imported += $insert->rowCount();
            }
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }

        success_response('CSV import complete', [
            'source' => 'admin_csv',
            'account_id' => $accountId,
            'imported' => $imported,
            'duplicates' => count($rows) - $imported,
        ], $imported > 0 ? 201 : 200);
    }

    private static function parseCsv(string $csv): array
    {
        if (str_starts_with($csv, "\xEF\xBB\xBF")) $csv = substr($csv, 3);
        if (!mb_check_encoding($csv, 'UTF-8') || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $csv)) {
            error_response('CSV must be UTF-8 text without control characters.', 422);
        }
        $pos = 0;
        $record = 0;
        $rows = [];
        while ($pos < strlen($csv)) {
            $record++;
            $fields = [];
            do {
                if (count($fields) >= count(self::CSV_HEADER)
                    || preg_match(self::CSV_FIELD, $csv, $m, PREG_UNMATCHED_AS_NULL, $pos) !== 1) {
                    self::csvError($record, 'Expected four CSV columns with valid quoting.');
                }
                $fields[] = $m[1] === null ? $m[2] : str_replace('""', '"', $m[1]);
                $pos += strlen($m[0]);
            } while ($m[3] === ',');

            if ($record === 1) {
                if ($fields !== self::CSV_HEADER) self::csvError($record, 'Header must be ' . implode(',', self::CSV_HEADER) . '.');
                continue;
            }
            if ($fields === ['']) continue;
            if (count($fields) !== count(self::CSV_HEADER)) self::csvError($record, 'Expected four CSV columns.');
            if (count($rows) === self::MAX_CSV_ROWS) error_response('Import at most 100 data records per file.', 422);

            [$externalId, $author, $content, $time] = array_map('trim', $fields);
            if (!preg_match('/\A[!-~]{1,200}\z/', $externalId)) self::csvError($record, 'external_id must be 1–200 printable ASCII characters without spaces.');
            if (!preg_match('/\A[^\r\n\t]{1,160}\z/u', $author)) self::csvError($record, 'author_name must be 1–160 characters on one line.');
            if ($content === '' || mb_strlen($content, 'UTF-8') > 8000) self::csvError($record, 'content must be 1–8000 characters.');
            $format = 'Y-m-d\TH:i:s\Z';
            $date = DateTimeImmutable::createFromFormat('!' . $format, $time, new DateTimeZone('UTC'));
            if (!$date || str_starts_with($time, '0000') || $date->format($format) !== $time) {
                self::csvError($record, 'occurred_at must be a valid UTC timestamp (YYYY-MM-DDTHH:MM:SSZ).');
            }
            $rows[] = [$externalId, $author, $content, $time];
        }
        if (!$rows) error_response('CSV must contain at least one data record.', 422);
        return $rows;
    }

    private static function csvError(int $record, string $message): never
    {
        error_response("CSV record $record: $message", 422);
    }

    private static function jsonBody(int $maxBytes): array
    {
        if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '', 2)[0])) !== 'application/json') {
            error_response('Use application/json for the request body.', 415);
        }
        $raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
        if ($raw === false) error_response('Could not read request body.', 400);
        if (strlen($raw) > $maxBytes) error_response('Request body is too large.', 413);
        $body = json_decode($raw, true, 16);
        if (!is_array($body) || array_is_list($body)) error_response('Expected a JSON object.', 400);
        return $body;
    }

    private static function positiveInt(mixed $value, string $field, int $max = PHP_INT_MAX): int
    {
        $parsed = (is_int($value) || is_string($value))
            ? filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => $max]])
            : false;
        if ($parsed === false) error_response("Invalid $field.", 422);
        return $parsed;
    }

    private static function queryString(string $field, int $max): string
    {
        $value = $_GET[$field] ?? '';
        if (!is_string($value) || !mb_check_encoding($value, 'UTF-8') || str_contains($value, "\0")
            || mb_strlen($value, 'UTF-8') > $max) {
            error_response("Invalid $field filter.", 422);
        }
        return trim($value);
    }
}
