<?php
// GET /api/detected-posts/{id} — full post details with matches, media, history, notes.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/DetectedPostService.php';

auth_required();

$id = (int) ($_GET['id'] ?? input_int('id'));
if ($id < 1) error_response('Invalid post ID.', 422);

$post = DetectedPostService::find($id);
if (!$post) error_response('Post not found', 404);

success_response('Detected post retrieved', $post);