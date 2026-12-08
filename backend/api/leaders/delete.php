<?php
// DELETE /api/leaders/delete?id= — remove leader (FKs set NULL on related rows).

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../middleware/validation.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = auth_required();

if (!in_array($_SERVER['REQUEST_METHOD'], ['DELETE', 'POST'], true)) {
    error_response('Method not allowed', 405);
}

$id = input_int('id');
if (!$id) error_response('Validation failed', 422, ['id' => 'required']);

$stmt = db()->prepare('SELECT name FROM tracked_leaders WHERE id = ?');
$stmt->execute([$id]);
$leader = $stmt->fetch();
if (!$leader) error_response('Leader not found', 404);

db()->prepare('DELETE FROM tracked_leaders WHERE id = ?')->execute([$id]);
ActivityLog::log((int) $admin['id'], 'leader.delete', 'leader', $id, "Removed leader {$leader['name']}");

success_response('Leader deleted');
