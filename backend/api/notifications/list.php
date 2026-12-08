<?php
// GET /api/notifications/list — paginated notification list.
// Query params: unread, page, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/Notification.php';
require_once __DIR__ . '/../../middleware/validation.php';

$admin = auth_required();
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    error_response('Method not allowed', 405);
}
header('Cache-Control: no-store');

$unreadOnly = in_array(input('unread'), [1, '1', 'true', true], true);
[$page, $limit] = pagination_params();

success_response('Notifications retrieved successfully', Notification::paginate((int) $admin['id'], $page, $limit, $unreadOnly));
