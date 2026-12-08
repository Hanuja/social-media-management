<?php
// GET /api/auth/profile

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/NotificationService.php';

$admin = auth_required();

success_response('Profile retrieved', [
    'id'               => (int) $admin['id'],
    'name'             => $admin['name'],
    'email'            => $admin['email'],
    'role'             => $admin['role'],
    'avatar_url'       => $admin['avatar_url'],
    'last_login_at'    => $admin['last_login_at'],
    'unread_notifs'    => NotificationService::unreadCount((int) $admin['id']),
]);
