<?php
// PATCH|POST /api/auth/update-profile — { name?, avatar_url?, current_password?, new_password? }

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = auth_required();

if (!in_array($_SERVER['REQUEST_METHOD'], ['PATCH', 'POST'], true)) {
    error_response('Method not allowed', 405);
}

$updates = [];
$args = [];

$name = sanitize_string(input('name'), 255);
if ($name !== null) { $updates[] = 'name = ?'; $args[] = $name; }

$avatar = sanitize_string(input('avatar_url'), 1000);
if ($avatar !== null) { $updates[] = 'avatar_url = ?'; $args[] = $avatar; }

$newPassword = input('new_password');
if ($newPassword !== null && $newPassword !== '') {
    $current = (string) input('current_password', '');
    if (!password_verify($current, $admin['password_hash'])) {
        error_response('Current password is incorrect', 422, ['current_password' => 'invalid']);
    }
    if (strlen((string) $newPassword) < 8) {
        error_response('Validation failed', 422, ['new_password' => 'must be at least 8 characters']);
    }
    $updates[] = 'password_hash = ?';
    $args[] = password_hash((string) $newPassword, PASSWORD_DEFAULT);
}

if (!$updates) error_response('Nothing to update', 422);

$args[] = (int) $admin['id'];
db()->prepare('UPDATE admins SET ' . implode(', ', $updates) . ', updated_at = NOW() WHERE id = ?')
    ->execute($args);

ActivityLog::log((int) $admin['id'], 'profile.update', 'admin', (int) $admin['id'], 'Profile updated');

$stmt = db()->prepare('SELECT id, name, email, role, avatar_url, last_login_at FROM admins WHERE id = ?');
$stmt->execute([(int) $admin['id']]);

success_response('Profile updated', $stmt->fetch());
