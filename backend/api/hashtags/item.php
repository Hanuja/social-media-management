<?php
// GET /api/hashtags/item?tag=... — one real hashtag with stats, sectors and trend classification.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$tag = TrendingService::validTag(sanitize_string(input('tag'), 180));
$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);

success_response('Hashtag detail retrieved', [
    'detail' => TrendingService::hashtagDetail($tag, $range, $platform, $includeDemo),
    'sample_size' => TrendingService::sampleSize($range, $platform, $includeDemo),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);