<?php
// GET /api/hashtags/rising — hashtags classified Rising from real period-over-period data.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
$limit = max(1, min(100, input_int('limit') ?: 20));

success_response('Rising hashtags retrieved', [
    'hashtags' => TrendingService::hashtags($range, $platform, $includeDemo, null, $limit, null, null, 'rising'),
    'sample_size' => TrendingService::sampleSize($range, $platform, $includeDemo),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);