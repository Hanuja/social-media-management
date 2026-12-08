<?php
// GET /api/trending/overview — issue/hashtag/keyword intelligence overview.
// Query: range, date_from, date_to, platform, include_demo

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);

success_response('Trending overview retrieved', TrendingService::overview($range, $platform, $includeDemo));