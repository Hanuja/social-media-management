<?php
// POST /api/trending/generate — algorithmic multilingual hashtag suggestions (NOT live trends).
// Body: topic (required), category_id, language (en|ta|si)

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

$admin = require_role(['super_admin', 'admin', 'editor']);

$topic = sanitize_string(input('topic'), 120);
if (!$topic) error_response('Topic is required.', 422);
$categoryId = input_int('category_id') ?: null;
$language = (string) input('language', 'en');

success_response('Hashtag suggestions generated', TrendingService::generate($topic, $categoryId, $language, (int) $admin['id']));