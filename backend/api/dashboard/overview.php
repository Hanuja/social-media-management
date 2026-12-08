<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';
require_once __DIR__ . '/../../models/ActivityLog.php';
require_once __DIR__ . '/../../models/Notification.php';
require_once __DIR__ . '/../../models/DetectedPost.php';
require_once __DIR__ . '/../../models/Post.php';
require_once __DIR__ . '/../../models/SocialAccount.php';

$adminId = (int) auth_required()['id'];
$range = resolve_date_range();
$platform = AnalyticsService::requestedPlatform();
$accounts = $platform ? SocialAccount::byPlatform($platform) : SocialAccount::all();
$connected = array_filter($accounts, static fn(array $a) => !$a['is_demo'] && $a['status'] === 'connected');
$scheduled = Post::scheduledUpcoming(5, $platform);
$content = Post::dashboardContent($range, $platform);

success_response('Dashboard overview retrieved', [
    'platform' => $platform,
    'period' => $range,
    'demo_mode' => AnalyticsService::isDemoMode(),
    'connected_accounts' => count($connected),
    'detected_stats' => DetectedPost::stats($range, $platform),
    'content_stats' => $content['stats'],
    'content_by_status' => $content['by_status'],
    'published_stats' => Post::publishedStats($range, $platform),
    'recent_posts' => DetectedPost::recent(6, $range, $platform),
    'upcoming_posts' => $scheduled,
    'upcoming_count' => (int) ($scheduled[0]['upcoming_count'] ?? 0),
    'notifications' => Notification::forAdmin($adminId, 6),
    'unread_notifs' => Notification::unreadCount($adminId),
    'activities' => ActivityLog::recent(8),
]);
