<?php
// GET /api/activities/recent — Settings → Activity Logs (raw audit trail).
// Query params: page, limit, search, action

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

require_role(['super_admin']);
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    error_response('Method not allowed', 405);
}
header('Cache-Control: no-store');

[$page, $limit] = pagination_params();
$filters = [];
foreach (['search' => 200, 'action' => 120] as $key => $max) {
    $value = input($key, '');
    if (!is_string($value) || !mb_check_encoding($value, 'UTF-8') || str_contains($value, "\0") || mb_strlen($value) > $max) {
        error_response('Validation failed', 422, [$key => "must be text of at most $max characters"]);
    }
    $filters[$key] = trim($value);
}

success_response('Recent activities retrieved', ActivityLog::auditPage($page, $limit, $filters['search'], $filters['action']));
