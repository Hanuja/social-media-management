<?php
// GET /api/dashboard/platforms — 5 individual social media platform cards & legacy overview.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';
require_once __DIR__ . '/../../models/SocialAccount.php';

auth_required();

$range = resolve_date_range();
$platform = AnalyticsService::requestedPlatform();
$accounts = $platform ? SocialAccount::byPlatform($platform) : SocialAccount::all();
$connected = array_filter($accounts, static fn($account) => !$account['is_demo'] && $account['status'] === 'connected');

success_response('Platform overview retrieved', [
    'demo_mode' => AnalyticsService::isDemoMode(),
    'period' => $range,
    'platform' => $platform,
    'cards' => AnalyticsService::platformCards($range, $platform),
    'accounts' => $accounts,
    'totals' => ['connected' => count($connected), 'followers' => array_sum(array_column($connected, 'followers_count'))],
]);
