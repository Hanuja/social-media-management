<?php
// GET /api/trending/category — category detail: terms, trending hashtags, matching posts.
// Query: slug (required), range, platform, include_demo, page, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$slug = sanitize_string(input('slug'), 80);
$category = $slug ? TrendingService::categoryBySlug($slug) : null;
if (!$category) error_response('Category not found', 404);

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
[$page, $limit] = pagination_params();

success_response('Category detail retrieved', [
    'category' => $category,
    'terms' => TrendingService::categoryTerms((int) $category['id']),
    'posts' => TrendingService::categoryPosts((int) $category['id'], $range, $platform, $includeDemo, $page, $limit),
    'sample_size' => TrendingService::sampleSize($range, $platform, $includeDemo),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);