<?php
// GET /api/trending/hashtags — hashtags extracted from collected post content.
// Query: range, platform, include_demo, q, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
$q = sanitize_string(input('q'), 100);
$limit = min(100, max(1, input_int('limit') ?: 50));

success_response('Trending hashtags retrieved', [
    'items' => TrendingService::hashtags($range, $platform, $includeDemo, $q, $limit),
    'sample_size' => TrendingService::sampleSize($range, $platform, $includeDemo),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);