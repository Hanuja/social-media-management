<?php
// GET /api/analytics/age-distribution

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';

auth_required();

$platform = input('platform') ?: null;
success_response('Age distribution retrieved', AnalyticsService::ageDistribution($platform));
