<?php
// GET /api/trending/hashtag — hashtag stats + the actual collected posts using it.
// Query: tag (required), range, platform, include_demo, page, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$tag = TrendingService::validTag((string) input('tag', ''));
$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
[$page, $limit] = pagination_params();

success_response('Hashtag detail retrieved', [
    'detail' => TrendingService::hashtagDetail($tag, $range, $platform, $includeDemo),
    'posts' => TrendingService::hashtagPosts($tag, $range, $platform, $includeDemo, $page, $limit),
    'sample_size' => TrendingService::sampleSize($range, $platform, $includeDemo),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);