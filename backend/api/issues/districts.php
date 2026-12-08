<?php
// GET /api/issues/districts — 25 districts with reliable post counts + coordinates.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/IssuesService.php';

auth_required();

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);

success_response('District distribution retrieved', IssuesService::districts($range, $platform, $includeDemo));