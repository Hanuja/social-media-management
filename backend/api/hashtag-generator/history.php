<?php
// /api/hashtag-generator/history
// GET        — paginated generation history.
// GET ?id=   — one generation with its suggestions/keywords.
// DELETE ?id= — remove a generation (owner or admin).
// Note: the front controller ignores extra path segments for text actions, so detail/delete use ?id=.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/HashtagGeneratorService.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = input_int('id');

if ($method === 'GET') {
    auth_required();
    if ($id) success_response('Generation retrieved', HashtagGeneratorService::historyItem($id));
    [$page, $limit] = pagination_params();
    success_response('Generation history retrieved', HashtagGeneratorService::history($page, $limit));
}

$admin = require_role(['super_admin', 'admin', 'editor']);
if ($method === 'DELETE') {
    if (!$id) error_response('id is required.', 422);
    HashtagGeneratorService::deleteHistory($id, $admin);
    ActivityLog::log((int) $admin['id'], 'hashtag.history_delete', 'ai_generated_hashtags', $id, 'Deleted generation #' . $id);
    success_response('Generation deleted');
}
error_response('Method not allowed', 405);