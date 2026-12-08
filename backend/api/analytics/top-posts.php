<?php
// GET /api/analytics/top-posts

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';

auth_required();

$range    = resolve_date_range();
$platform = input('platform') ?: null;
$sort     = (string) (input('sort') ?: 'engagement');

success_response('Top posts retrieved', [
    'period' => $range,
    'items'  => AnalyticsService::topPosts($range, $platform, $sort),
]);
