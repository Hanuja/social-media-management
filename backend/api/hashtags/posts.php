<?php
// GET /api/hashtags/posts?tag=... — the actual collected posts containing the hashtag.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$tag = TrendingService::validTag(sanitize_string(input('tag'), 180));
$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
[$page, $limit] = pagination_params();

success_response('Hashtag posts retrieved', [
    'posts' => TrendingService::hashtagPosts($tag, $range, $platform, $includeDemo, $page, $limit),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);