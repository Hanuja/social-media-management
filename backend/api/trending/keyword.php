<?php
// GET /api/trending/keyword — keyword stats + the actual collected posts mentioning it.
// Query: id (tracked keyword id) or keyword (text), range, platform, include_demo, page, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$id = input_int('id');
$keywordRow = null;
if ($id) {
    $stmt = db()->prepare('SELECT k.*, c.slug AS category_slug, c.name_en AS category_name, l.name AS leader_name FROM tracked_keywords k LEFT JOIN issue_categories c ON c.id = k.category_id LEFT JOIN tracked_leaders l ON l.id = k.leader_id WHERE k.id = ?');
    $stmt->execute([$id]);
    $keywordRow = $stmt->fetch();
    if (!$keywordRow) error_response('Keyword not found', 404);
    $keyword = $keywordRow['keyword'];
} else {
    $keyword = sanitize_string(input('keyword'), 180);
    if (!$keyword) error_response('Provide id or keyword.', 422);
}

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
[$page, $limit] = pagination_params();

success_response('Keyword detail retrieved', [
    'keyword_row' => $keywordRow,
    'detail' => TrendingService::keywordDetail($keyword, $range, $platform, $includeDemo),
    'posts' => TrendingService::keywordPosts($keyword, $range, $platform, $includeDemo, $page, $limit),
    'sample_size' => TrendingService::sampleSize($range, $platform, $includeDemo),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);