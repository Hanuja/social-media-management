<?php
// GET /api/issues/overview — issues overview: trend summary + districts + official updates.
// Query: range, date_from, date_to, platform, include_demo

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/IssuesService.php';

auth_required();

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);

$overview = TrendingService::overview($range, $platform, $includeDemo);
$overview['districts'] = IssuesService::districts($range, $platform, $includeDemo);
$overview['government_updates'] = IssuesService::governmentUpdates(null, null, 1, 5)['items'];
$overview['timeline'] = IssuesService::timeline(null, 10);

success_response('Issues overview retrieved', $overview);