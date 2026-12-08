<?php
// GET /api/analytics/reports?type=daily|weekly|monthly&platform=

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';

auth_required();

$type     = (string) (input('type') ?: 'weekly');
$platform = input('platform') ?: null;

success_response('Report retrieved', AnalyticsService::periodReport($type, $platform));
