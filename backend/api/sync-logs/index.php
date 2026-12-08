<?php
// GET /api/sync-logs

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';

auth_required();

[$page, $limit, $offset] = pagination_params();
$total = (int) db()->query('SELECT COUNT(*) FROM sync_logs')->fetchColumn();

$stmt = db()->prepare(
    "SELECT s.*, a.account_name, a.handle
     FROM sync_logs s
     LEFT JOIN social_accounts a ON a.id = s.account_id
     ORDER BY s.started_at DESC
     LIMIT $limit OFFSET $offset"
);
$stmt->execute();

success_response('Sync logs retrieved', [
    'items' => $stmt->fetchAll(),
    'total' => $total,
    'page'  => $page,
    'limit' => $limit,
]);
