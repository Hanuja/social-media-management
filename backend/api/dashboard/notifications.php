<?php
// GET /api/dashboard/notifications — recent notifications.
// Query params: unread (1), limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/Notification.php';

$admin = auth_required();
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    error_response('Method not allowed', 405);
}
header('Cache-Control: no-store');

$adminId = (int) $admin['id'];
$unreadOnly = in_array(input('unread'), [1, '1', 'true', true], true);
$limit = min(50, max(1, input_int('limit', 20)));

success_response('Notifications retrieved successfully', [
    'items'        => Notification::forAdmin($adminId, $limit, $unreadOnly),
    'unread_count' => Notification::unreadCount($adminId),
]);
