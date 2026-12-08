<?php
// GET /api/analytics/engagement

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';

auth_required();

$range    = resolve_date_range();
$platform = input('platform') ?: null;

success_response('Engagement analytics retrieved', [
    'period' => $range,
    ...AnalyticsService::engagement($range, $platform),
]);
