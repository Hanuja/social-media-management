<?php
// GET /api/dashboard/statistics — KPI cards data.
// Query params: date_from, date_to

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';
require_once __DIR__ . '/../../models/DetectedPost.php';
require_once __DIR__ . '/../../models/Post.php';
require_once __DIR__ . '/../../models/ActivityLog.php';
require_once __DIR__ . '/../../middleware/validation.php';

auth_required();

$dateFrom = validate_date('date_from');
$dateTo   = validate_date('date_to');

$where = '1=1';
$args  = [];
if ($dateFrom) { $where .= ' AND detected_at::date >= ?'; $args[] = $dateFrom; }
if ($dateTo)   { $where .= ' AND detected_at::date <= ?'; $args[] = $dateTo; }

$stmt = db()->prepare(
    "SELECT COUNT(*) AS total_posts,
            COUNT(*) FILTER (WHERE sentiment='positive') AS positive,
            COUNT(*) FILTER (WHERE sentiment='negative') AS negative,
            COUNT(*) FILTER (WHERE sentiment='neutral') AS neutral,
            COALESCE(SUM(likes),0) AS total_likes,
            COALESCE(SUM(comments),0) AS total_comments,
            COALESCE(SUM(shares),0) AS total_shares,
            COALESCE(SUM(impressions),0) AS total_impressions
     FROM detected_public_posts WHERE $where"
);
$stmt->execute($args);
$detected = $stmt->fetch();

$content = Post::stats();
$published = Post::publishedStats();

success_response('Statistics retrieved successfully', [
    'date_range' => ['from' => $dateFrom, 'to' => $dateTo],
    'detected'   => $detected,
    'content'    => $content,
    'published'  => $published,
    'activities_today' => ActivityLog::countToday(),
]);
