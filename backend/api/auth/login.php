<?php
// POST /api/auth/login

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/Admin.php';
require_once __DIR__ . '/../../models/ActivityLog.php';
require_once __DIR__ . '/../../helpers/logger.php';
require_once __DIR__ . '/../../helpers/rate-limit.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    error_response('Method not allowed', 405);
}

if (!rate_limit('login', 10, 300)) {
    error_response('Too many login attempts. Please try again later.', 429);
}

require_fields(['email', 'password']);

$email = input('email');
$password = input('password');
if (!is_string($email) || !is_string($password) || strlen($password) > 1024) error_response('Invalid credentials', 401);
$email = strtolower(trim($email));
if ($email === 'admin@demo.com' && getenv('APP_ENV') !== 'development') error_response('Invalid credentials', 401);

$admin = Admin::findByEmail($email);
if (!$admin || !password_verify($password, $admin['password_hash'])) {
    app_log('warning', 'Failed login attempt', ['email' => $email]);
    ActivityLog::log(null, 'auth.login_failed', 'admin', null, "Failed login for $email");
    error_response('Invalid credentials', 401);
}
if (!$admin['is_active']) {
    error_response('Account is disabled', 403);
}

Admin::touchLogin((int) $admin['id']);
ActivityLog::log((int) $admin['id'], 'auth.login', 'admin', (int) $admin['id'], 'Admin logged in');

$token = jwt_create($admin, input('remember') === true);

success_response('Login successful', [
    'token' => $token,
    'admin' => [
        'id'         => (int) $admin['id'],
        'name'       => $admin['name'],
        'email'      => $admin['email'],
        'role'       => $admin['role'],
        'avatar_url' => $admin['avatar_url'],
    ],
]);
