<?php
// GET /api/issues/posts — collected posts for a category.
// Query: slug or category_id (required), range, platform, include_demo, page, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$slug = sanitize_string(input('slug'), 80);
$categoryId = input_int('category_id');
$category = $slug ? TrendingService::categoryBySlug($slug) : null;
if (!$category && $categoryId) {
    $stmt = db()->prepare('SELECT * FROM issue_categories WHERE id = ?');
    $stmt->execute([$categoryId]);
    $category = $stmt->fetch() ?: null;
}
if (!$category) error_response('Category not found', 404);

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
[$page, $limit] = pagination_params();

success_response('Category posts retrieved', [
    'category' => $category,
    'posts' => TrendingService::categoryPosts((int) $category['id'], $range, $platform, $includeDemo, $page, $limit),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);