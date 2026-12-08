<?php
// GET /api/issues/trending — trending hashtags + keywords with period growth.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
$limit = max(1, min(50, (int) input('limit', 20)));

success_response('Trending issues retrieved', [
    'hashtags' => TrendingService::hashtags($range, $platform, $includeDemo, null, $limit),
    'keywords' => TrendingService::keywords($range, $platform, $includeDemo, null, $limit),
    'sample_size' => TrendingService::sampleSize($range, $platform, $includeDemo),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);