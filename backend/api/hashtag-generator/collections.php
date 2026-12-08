<?php
// /api/hashtag-generator/collections — GET list (with items) | DELETE ?id= (owner or admin).

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/HashtagGeneratorService.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'GET') {
    auth_required();
    success_response('Collections retrieved', HashtagGeneratorService::collections());
}

$admin = require_role(['super_admin', 'admin', 'editor']);
if ($method === 'DELETE') {
    $id = input_int('id');
    if (!$id) error_response('id is required.', 422);
    HashtagGeneratorService::deleteCollection($id, $admin);
    ActivityLog::log((int) $admin['id'], 'hashtag.collection_delete', 'hashtag_saved_collections', $id, 'Deleted collection #' . $id);
    success_response('Collection deleted');
}
error_response('Method not allowed', 405);