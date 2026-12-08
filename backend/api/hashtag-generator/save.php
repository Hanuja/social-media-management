<?php
// POST /api/hashtag-generator/save — save selected hashtags as a named collection.
// Body: name, generation_id (optional), hashtags: [{hashtag, language, source_type}].

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/HashtagGeneratorService.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = require_role(['super_admin', 'admin', 'editor']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);

$items = input('hashtags');
if (!is_array($items)) $items = [];
$col = HashtagGeneratorService::saveCollection(
    (string) sanitize_string(input('name'), 160),
    input_int('generation_id'),
    $items,
    (int) $admin['id']
);
ActivityLog::log((int) $admin['id'], 'hashtag.collection_save', 'hashtag_saved_collections', $col['id'],
    'Saved collection "' . $col['name'] . '" (' . count($col['items']) . ' tags)');
success_response('Collection saved', $col);