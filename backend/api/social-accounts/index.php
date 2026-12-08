<?php
// GET /api/social-accounts — list all accounts without secrets.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/SocialAccount.php';
require_once __DIR__ . '/../../services/SocialOAuthService.php';

auth_required();
if ($_SERVER['REQUEST_METHOD'] !== 'GET') error_response('Method not allowed', 405);

$q = input('q', '');
$platform = input('platform', '');
$status = input('status', '');
if (!is_string($q) || !is_string($platform) || !is_string($status)) error_response('Invalid account filter.', 422);
$q = mb_strtolower(sanitize_string($q, 100));
$includeDemo = input('include_demo') === '1';
$items = array_values(array_filter(SocialAccount::all(), static fn($a) =>
    ($platform === '' || $a['platform'] === $platform) &&
    ($status === '' || ($status === 'demo' ? $a['is_demo'] : ($includeDemo || !$a['is_demo']) && $a['status'] === $status)) &&
    ($q === '' || str_contains(mb_strtolower($a['platform']), $q) || str_contains(mb_strtolower($a['account_name']), $q) || str_contains(mb_strtolower($a['handle'] ?? ''), $q))
));
$providers = [];
$publishProviders = [];
foreach (SocialOAuthService::providers() as $slug) {
    $providers[$slug] = SocialOAuthService::configured($slug);
    $publishProviders[$slug] = $providers[$slug] && SocialOAuthService::publishingEnabled($slug)
        && ($slug !== 'youtube' || SocialOAuthService::youtubePublishingPolicyReady());
}

success_response('Social accounts retrieved', [
    'items' => $items,
    'totals' => SocialAccount::totals(),
    'platform_stats' => SocialAccount::platformStats(),
    'oauth_providers' => $providers,
    'publish_providers' => $publishProviders,
]);
