<?php
// GET  /api/admins — list admins (safe columns)
// POST /api/admins — create { name, email, password, role }

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../middleware/validation.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    require_role(['super_admin', 'admin']);
    $items = db()->query(
        'SELECT id, name, email, role, avatar_url, is_active, last_login_at, created_at
         FROM admins ORDER BY name'
    )->fetchAll();
    success_response('Admins retrieved', ['items' => $items]);
}

if ($method !== 'POST') {
    header('Allow: GET, POST');
    error_response('Method not allowed', 405);
}

$admin = require_role(['super_admin']);
$actorId = (int) $admin['id'];
$name = input('name');
$email = input('email');
$password = input('password');
$role = validate_enum('role', ['super_admin', 'admin', 'editor', 'viewer']);

if (!is_string($name) || !mb_check_encoding($name, 'UTF-8')) {
    error_response('Validation failed', 422, ['name' => 'must be valid text']);
}
$name = trim($name);
if ($name === '' || mb_strlen($name) > 160 || str_contains($name, "\0")) {
    error_response('Validation failed', 422, ['name' => 'must be 1–160 characters']);
}
$email = is_string($email) ? strtolower(trim($email)) : '';
if (strlen($email) > 190 || !is_valid_email($email)) {
    error_response('Validation failed', 422, ['email' => 'invalid email']);
}
if (!is_string($password) || strlen($password) < 8 || strlen($password) > 72 || str_contains($password, "\0")) {
    error_response('Validation failed', 422, ['password' => 'must be 8–72 bytes, without NUL bytes']);
}
$passwordHash = password_hash($password, PASSWORD_DEFAULT);

$pdo = db();
$pdo->beginTransaction();
try {
    // Recheck the actor under a lock so a concurrent demotion cannot authorize this write.
    $actor = $pdo->prepare("SELECT 1 FROM admins WHERE id = ? AND role = 'super_admin' AND is_active FOR UPDATE");
    $actor->execute([$actorId]);
    if (!$actor->fetchColumn()) {
        $pdo->rollBack();
        error_response('Insufficient permissions', 403);
    }

    $stmt = $pdo->prepare(
        'INSERT INTO admins (name, email, password_hash, role, role_id)
         VALUES (?, ?, ?, ?, (SELECT id FROM roles WHERE slug = ?))
         ON CONFLICT (email) DO NOTHING RETURNING id'
    );
    $stmt->execute([$name, $email, $passwordHash, $role, $role]);
    $id = $stmt->fetchColumn();
    if ($id === false) {
        $pdo->rollBack();
        error_response('Email already in use', 409);
    }

    ActivityLog::log($actorId, 'admin.create', 'admin', (int) $id, "Created admin $name ($role)");
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $e;
}

success_response('Admin created', ['id' => (int) $id], 201);
