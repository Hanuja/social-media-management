<?php
// GET /api/analytics/countries

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';

auth_required();

$platform = input('platform') ?: null;
success_response('Country analytics retrieved', AnalyticsService::countries($platform));
