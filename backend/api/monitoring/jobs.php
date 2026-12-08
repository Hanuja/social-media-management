<?php
// GET /api/monitoring/jobs — recent detection job runs (status, counts, messages).

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';

auth_required();

$limit = max(1, min(100, input_int('limit') ?: 20));
$status = input('status');
$where = '1=1';
$args = [];
if (in_array($status, ['running', 'success', 'failed', 'skipped', 'rate_limited'], true)) {
    $where .= ' AND status = ?';
    $args[] = $status;
}
$stmt = db()->prepare("SELECT j.*, a.name AS triggered_by_name FROM monitoring_jobs j
    LEFT JOIN admins a ON a.id = j.triggered_by WHERE $where ORDER BY j.id DESC LIMIT $limit");
$stmt->execute($args);
$last = db()->query("SELECT MAX(finished_at) FROM monitoring_jobs WHERE status = 'success'")->fetchColumn();
success_response('Monitoring jobs retrieved', ['jobs' => $stmt->fetchAll(), 'last_success_at' => $last ?: null]);