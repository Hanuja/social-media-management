<?php
// GET /api/monitoring/logs — API sync logs (success/failure per account, quota info when provided).

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';

auth_required();

$limit = max(1, min(100, input_int('limit') ?: 30));
$status = input('status');
$where = '1=1';
$args = [];
if (in_array($status, ['success', 'failed', 'partial'], true)) {
    $where .= ' AND s.status = ?';
    $args[] = $status;
}
$stmt = db()->prepare("SELECT s.*, a.account_name FROM sync_logs s
    LEFT JOIN social_accounts a ON a.id = s.account_id WHERE $where ORDER BY s.id DESC LIMIT $limit");
$stmt->execute($args);
success_response('Sync logs retrieved', ['logs' => $stmt->fetchAll()]);