<?php
// GET /api/roles — roles & mapped permissions for RBAC management.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';

auth_required();
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    error_response('Method not allowed', 405);
}

$roles = db()->query('SELECT id, slug, name, description, created_at FROM roles ORDER BY id')->fetchAll();
$perms = db()->query('SELECT id, slug, name, module, created_at FROM permissions ORDER BY module, id')->fetchAll();
$map   = db()->query('SELECT role_id, permission_id FROM role_permissions')->fetchAll();

$byRole = [];
foreach ($map as $m) {
    $byRole[(int) $m['role_id']][] = (int) $m['permission_id'];
}

foreach ($roles as &$r) {
    $r['permission_ids'] = $byRole[(int) $r['id']] ?? [];
}

success_response('Roles & permissions retrieved', [
    'roles'       => $roles,
    'permissions' => $perms,
]);
