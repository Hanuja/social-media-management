<?php
// PATCH|POST /api/notifications/mark-all-read

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/Notification.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = auth_required();

if (!in_array($_SERVER['REQUEST_METHOD'], ['PATCH', 'POST'], true)) {
    header('Allow: PATCH, POST');
    error_response('Method not allowed', 405);
}

$adminId = (int) $admin['id'];
$updated = Notification::markAllRead($adminId);
if ($updated > 0) {
    ActivityLog::log($adminId, 'notification.mark_all_read', 'notification', null, "Marked $updated notification(s) read");
}

success_response('All notifications marked as read', ['updated' => $updated]);
