<?php
// POST /api/detected-posts/{id}/notes — internal admin note on a detected post.
// Body: note

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/DetectedPostService.php';

$admin = require_role(['super_admin', 'admin', 'editor']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);

$id = (int) ($_GET['id'] ?? input_int('id'));
if ($id < 1) error_response('Invalid post ID.', 422);
$note = sanitize_string(input('note'), 2000);
if (!$note) error_response('Note is required.', 422);

success_response('Note added', DetectedPostService::addNote($id, $note, (int) $admin['id']), 201);