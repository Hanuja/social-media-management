<?php
// GET /api/detected-posts/{id}/related — posts sharing hashtags/keywords/categories.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/DetectedPostService.php';

auth_required();

$id = (int) ($_GET['id'] ?? input_int('id'));
if ($id < 1) error_response('Invalid post ID.', 422);

success_response('Related posts retrieved', ['items' => DetectedPostService::related($id, min(12, max(1, input_int('limit') ?: 6)))]);