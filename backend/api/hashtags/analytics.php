<?php
// GET /api/hashtags/analytics?tag=... — usage history from stored daily snapshots + period stats.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$tag = TrendingService::validTag(sanitize_string(input('tag'), 180));
$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
$days = max(7, min(365, input_int('days') ?: 90));

success_response('Hashtag analytics retrieved', [
    'detail' => TrendingService::hashtagDetail($tag, $range, $platform, $includeDemo),
    'history' => TrendingService::hashtagHistory($tag, $includeDemo, $days),
    'history_days' => $days,
    'sample_size' => TrendingService::sampleSize($range, $platform, $includeDemo),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);