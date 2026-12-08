<?php
// GET /api/dashboard/analytics — chart-ready series.
// Query params: days (default 30)

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';
require_once __DIR__ . '/../../models/DetectedPost.php';
require_once __DIR__ . '/../../models/Post.php';

auth_required();

$platform = AnalyticsService::requestedPlatform();
$days = min(365, max(7, input_int('days', 30)));
$range = input('range') === null
    ? resolve_date_range('custom', gmdate('Y-m-d', time() - ($days - 1) * 86400), gmdate('Y-m-d'))
    : resolve_date_range();

success_response('Analytics retrieved successfully', DetectedPost::dashboardSeries($range, $platform) + [
    'period' => $range,
    'platform' => $platform,
    'platform_growth' => AnalyticsService::platformGrowth($range, $platform),
    'published_by_platform' => Post::publishedByPlatform($range, $platform),
]);
