<?php
// POST /api/hashtag-generator/copy-collection — return a saved collection formatted for copy/export.
// Body: collection_id.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/HashtagGeneratorService.php';

auth_required();
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);

$id = input_int('collection_id');
if (!$id) error_response('collection_id is required.', 422);
success_response('Collection ready to copy', HashtagGeneratorService::copyCollection($id));