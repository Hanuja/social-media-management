<?php
// GET /api/platform-api/notifications — List notifications
// PATCH /api/platform-api/notifications/{id}/read — Mark as read

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH;
$pathParts = explode('/', trim($path, '/'));

// Extract notification ID if present
$notificationId = null;
if (count($pathParts) >= 5 && is_numeric($pathParts[4])) {
    $notificationId = (int) $pathParts[4];
}

if ($method === 'GET') {
    // List notifications
    $status = sanitize_string(input('status'), 40);
    $limit = input_int('limit', 50);

    $conditions = ['1=1'];
    $params = [];

    if ($status) {
        $conditions[] = 'an.status = ?';
        $params[] = $status;
    }

    $whereClause = implode(' AND ', $conditions);

    $sql = "SELECT an.*, ac.platform, ac.account_name
            FROM api_notifications an
            LEFT JOIN api_connections ac ON an.connection_id = ac.id
            WHERE $whereClause
            ORDER BY an.created_at DESC
            LIMIT ?";
    $params[] = $limit;

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $notifications = $stmt->fetchAll();

    success_response('Notifications retrieved', [
        'notifications' => $notifications,
        'total' => count($notifications)
    ]);
}

if ($method === 'PATCH' && $notificationId && end($pathParts) === 'read') {
    // Mark notification as read
    $sql = "UPDATE api_notifications
            SET status = 'read',
                read_at = NOW()
            WHERE id = ? RETURNING *";
    $stmt = db()->prepare($sql);
    $stmt->execute([$notificationId]);
    $notification = $stmt->fetch();

    if (!$notification) {
        error_response('Notification not found', 404);
    }

    success_response('Notification marked as read', ['notification' => $notification]);
}

error_response('Method not allowed', 405);
