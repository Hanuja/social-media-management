<?php
// GET /api/analytics/platform-comparison

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';

auth_required();

$range = resolve_date_range();
success_response('Platform comparison retrieved', [
    'period' => $range,
    'items'  => AnalyticsService::platformComparison($range),
]);
