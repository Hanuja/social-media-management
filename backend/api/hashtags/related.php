<?php
// GET /api/hashtags/related?tag=... — co-occurring hashtags and keywords from the same posts.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$tag = TrendingService::validTag(sanitize_string(input('tag'), 180));
$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
$limit = max(1, min(30, input_int('limit') ?: 10));

success_response('Related terms retrieved', array_merge(
    TrendingService::hashtagRelated($tag, $range, $platform, $includeDemo, $limit),
    ['period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']], 'include_demo' => $includeDemo],
));