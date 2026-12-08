<?php
// PATCH|POST /api/leaders/update?id= — update fields or toggle is_active.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../middleware/validation.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = auth_required();

if (!in_array($_SERVER['REQUEST_METHOD'], ['PATCH', 'POST'], true)) {
    error_response('Method not allowed', 405);
}

$id = input_int('id');
if (!$id) error_response('Validation failed', 422, ['id' => 'required']);

$stmt = db()->prepare('SELECT * FROM tracked_leaders WHERE id = ?');
$stmt->execute([$id]);
$leader = $stmt->fetch();
if (!$leader) error_response('Leader not found', 404);

$map = ['name' => 255, 'party' => 120, 'position' => 160, 'country' => 120,
        'avatar_url' => 1000, 'profile_url' => 1000];
$fields = []; $args = [];
foreach ($map as $col => $max) {
    $v = input($col);
    if ($v !== null) { $fields[] = "$col = ?"; $args[] = sanitize_string((string) $v, $max); }
}

$active = input('is_active');
if ($active !== null) { $fields[] = 'is_active = ?'; $args[] = filter_var($active, FILTER_VALIDATE_BOOLEAN) ? 'TRUE' : 'FALSE'; }

if (!$fields) error_response('Nothing to update', 422);
$args[] = $id;
db()->prepare('UPDATE tracked_leaders SET ' . implode(', ', $fields) . ', updated_at = NOW() WHERE id = ?')
    ->execute($args);

ActivityLog::log((int) $admin['id'], 'leader.update', 'leader', $id, "Updated leader #$id");
success_response('Leader updated');
