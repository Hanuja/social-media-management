<?php
// PATCH|POST /api/notifications/mark-read — body: { id } or { ids: [...] } (max 100)

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/Notification.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = auth_required();

if (!in_array($_SERVER['REQUEST_METHOD'], ['PATCH', 'POST'], true)) {
    header('Allow: PATCH, POST');
    error_response('Method not allowed', 405);
}

$ids = input('ids');
if ($ids === null) {
    $ids = [input('id')];
}
if (!is_array($ids) || !array_is_list($ids) || !$ids || count($ids) > 100) {
    error_response('Validation failed', 422, ['ids' => 'provide a list of 1–100 notification IDs']);
}

$valid = [];
foreach ($ids as $value) {
    $id = (is_int($value) || is_string($value))
        ? filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])
        : false;
    if ($id === false) error_response('Validation failed', 422, ['ids' => 'IDs must be positive integers']);
    $valid[$id] = $id;
}

$adminId = (int) $admin['id'];
$updated = Notification::markReadMany(array_values($valid), $adminId);
if ($updated > 0) {
    ActivityLog::log($adminId, 'notification.mark_read', 'notification', null, "Marked $updated notification(s) read");
}

success_response('Notifications marked as read', ['updated' => $updated]);
