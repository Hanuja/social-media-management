<?php
// GET /api/hashtags/seeds — admin seed monitoring hashtags, with observed usage kept separate.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);

success_response('Seed hashtags retrieved', [
    'seeds' => TrendingService::seedHashtags($range, $platform, $includeDemo),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
    'note' => 'Seed hashtags are administrator-provided monitoring terms. They are not trends unless real collected posts use them.',
]);