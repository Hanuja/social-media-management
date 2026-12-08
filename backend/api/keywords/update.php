<?php
// PATCH|POST /api/keywords/update?id= — { keyword?, leader_id?, is_active? }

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

$stmt = db()->prepare('SELECT * FROM tracked_keywords WHERE id = ?');
$stmt->execute([$id]);
$kw = $stmt->fetch();
if (!$kw) error_response('Keyword not found', 404);

$fields = []; $args = [];
$v = input('keyword');
if ($v !== null) { $fields[] = 'keyword = ?'; $args[] = sanitize_string((string) $v, 255); }
$v = input('leader_id');
if ($v !== null) { $fields[] = 'leader_id = ?'; $args[] = $v === '' ? null : (int) $v; }
$v = input('is_active');
if ($v !== null) { $fields[] = 'is_active = ?'; $args[] = filter_var($v, FILTER_VALIDATE_BOOLEAN) ? 'TRUE' : 'FALSE'; }

if (!$fields) error_response('Nothing to update', 422);
$args[] = $id;
db()->prepare('UPDATE tracked_keywords SET ' . implode(', ', $fields) . ' WHERE id = ?')->execute($args);

ActivityLog::log((int) $admin['id'], 'keyword.update', 'keyword', $id, "Updated keyword #$id");
success_response('Keyword updated');
