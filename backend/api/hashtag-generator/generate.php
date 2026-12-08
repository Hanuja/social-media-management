<?php
// POST /api/hashtag-generator/generate — algorithmic, content-based hashtag suggestions.
// Body: content (or title), title, category_id, language (en|ta|si|auto), platform.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/HashtagGeneratorService.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = require_role(['super_admin', 'admin', 'editor']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);

$result = HashtagGeneratorService::generate([
    'content'     => sanitize_string(input('content'), 5000),
    'title'       => sanitize_string(input('title'), 255),
    'category_id' => input('category_id'),
    'language'    => input('language'),
    'platform'    => input('platform'),
], (int) $admin['id']);

ActivityLog::log((int) $admin['id'], 'hashtag.generate', 'ai_generated_hashtags', $result['id'],
    'Generated ' . count($result['suggestions']) . ' hashtag suggestions');
success_response('Hashtag suggestions generated', $result);