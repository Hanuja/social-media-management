<?php
// GET /api/monitoring/activities — monitoring syncs, alerts, and audit trail.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';

auth_required();

[$page, $limit, $offset] = pagination_params();
$total = (int) db()->query(
    "SELECT COUNT(*) FROM admin_activity_logs WHERE action LIKE 'monitoring.%' OR action LIKE 'leader.%' OR action LIKE 'keyword.%' OR action LIKE 'sync.%'"
)->fetchColumn();

$stmt = db()->prepare(
    "SELECT a.id, a.action, a.entity_type, a.created_at
     FROM admin_activity_logs a
     WHERE a.action LIKE 'monitoring.%' OR a.action LIKE 'leader.%' OR a.action LIKE 'keyword.%' OR a.action LIKE 'sync.%'
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT $limit OFFSET $offset"
);
$stmt->execute();

success_response('Monitoring activities retrieved', [
    'items' => $stmt->fetchAll(),
    'total' => $total,
    'page'  => $page,
    'limit' => $limit,
]);
