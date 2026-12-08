<?php
// GET /api/analytics/active-times

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';

auth_required();

$platform = input('platform') ?: null;
success_response('Active time analytics retrieved', [
    ...AnalyticsService::activeTimes($platform),
    ...AnalyticsService::activeTimesFull($platform),
]);
