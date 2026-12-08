<?php
// GET /api/analytics/audience-growth

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';

auth_required();

$range       = resolve_date_range();
$granularity = (string) (input('granularity') ?: 'daily');
$platform    = input('platform') ?: null;

success_response('Audience growth retrieved', [
    'period' => $range,
    ...AnalyticsService::audienceGrowth($range, $granularity, $platform),
]);
