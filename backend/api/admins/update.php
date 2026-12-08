<?php
// PATCH|POST /api/admins/update?id= — { name?, role?, is_active?, password? }
// Super admins can manage other accounts only.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../middleware/validation.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = require_role(['super_admin']);
$actorId = (int) $admin['id'];

if (!in_array($_SERVER['REQUEST_METHOD'], ['PATCH', 'POST'], true)) {
    header('Allow: PATCH, POST');
    error_response('Method not allowed', 405);
}

$value = input('id');
$id = (is_int($value) || is_string($value))
    ? filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])
    : false;
if ($id === false) error_response('Validation failed', 422, ['id' => 'must be a positive integer']);
if ($id === $actorId) error_response('Cannot modify your own account here', 422);

$fields = [];
$args = [];
$name = input('name');
if ($name !== null) {
    if (!is_string($name) || !mb_check_encoding($name, 'UTF-8')) {
        error_response('Validation failed', 422, ['name' => 'must be valid text']);
    }
    $name = trim($name);
    if ($name === '' || mb_strlen($name) > 160 || str_contains($name, "\0")) {
        error_response('Validation failed', 422, ['name' => 'must be 1–160 characters']);
    }
    $fields[] = 'name = ?';
    $args[] = $name;
}
if (input('role') !== null) {
    $role = validate_enum('role', ['super_admin', 'admin', 'editor', 'viewer']);
    $fields[] = 'role = ?';
    $args[] = $role;
    $fields[] = 'role_id = (SELECT id FROM roles WHERE slug = ?)';
    $args[] = $role;
}
$active = input('is_active');
if ($active !== null) {
    $active = match ($active) {
        true, 1, '1', 'true' => 'TRUE',
        false, 0, '0', 'false' => 'FALSE',
        default => null,
    };
    if ($active === null) error_response('Validation failed', 422, ['is_active' => 'must be a boolean']);
    $fields[] = 'is_active = ?';
    $args[] = $active;
}
$password = input('password');
if ($password !== null && $password !== '') {
    if (!is_string($password) || strlen($password) < 8 || strlen($password) > 72 || str_contains($password, "\0")) {
        error_response('Validation failed', 422, ['password' => 'must be 8–72 bytes, without NUL bytes']);
    }
    $fields[] = 'password_hash = ?';
    $args[] = password_hash($password, PASSWORD_DEFAULT);
}
if (!$fields) error_response('Nothing to update', 422);

$pdo = db();
$pdo->beginTransaction();
try {
    // Lock both rows in ID order and recheck the actor. Two super admins cannot disable one another concurrently.
    $stmt = $pdo->prepare(
        "SELECT id, CASE WHEN role = 'super_admin' AND is_active THEN 1 ELSE 0 END
         FROM admins WHERE id IN (CAST(? AS BIGINT), CAST(? AS BIGINT)) ORDER BY id FOR UPDATE"
    );
    $stmt->execute([$actorId, $id]);
    $locked = $stmt->fetchAll(PDO::FETCH_KEY_PAIR);
    if ((int) ($locked[$actorId] ?? 0) !== 1) {
        $pdo->rollBack();
        error_response('Insufficient permissions', 403);
    }
    if (!array_key_exists($id, $locked)) {
        $pdo->rollBack();
        error_response('Admin not found', 404);
    }

    $args[] = $id;
    $pdo->prepare('UPDATE admins SET ' . implode(', ', $fields) . ', updated_at = NOW() WHERE id = ?')->execute($args);
    ActivityLog::log($actorId, 'admin.update', 'admin', $id, "Updated admin #$id");
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    throw $e;
}

success_response('Admin updated');
