<?php
// DELETE /api/keywords/delete?id=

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

$stmt = db()->prepare('SELECT keyword FROM tracked_keywords WHERE id = ?');
$stmt->execute([$id]);
$kw = $stmt->fetch();
if (!$kw) error_response('Keyword not found', 404);

db()->prepare('DELETE FROM tracked_keywords WHERE id = ?')->execute([$id]);
ActivityLog::log((int) $admin['id'], 'keyword.delete', 'keyword', $id, "Stopped tracking \"{$kw['keyword']}\"");

success_response('Keyword deleted');
