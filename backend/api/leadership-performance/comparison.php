<?php
// GET /api/leadership-performance/compare — Compare multiple leaders

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $range = resolve_date_range();
    $leaderIds = input('leader_ids');

    if (!$leaderIds) {
        error_response('leader_ids parameter is required', 422);
    }

    // Parse leader IDs
    $ids = array_map('intval', explode(',', $leaderIds));
    $ids = array_filter($ids, fn($id) => $id > 0);

    if (count($ids) < 2) {
        error_response('At least 2 leader IDs are required for comparison', 422);
    }

    if (count($ids) > 10) {
        error_response('Maximum 10 leaders can be compared at once', 422);
    }

    $placeholders = implode(',', array_fill(0, count($ids), '?'));

    // Get leader details
    $leaderSql = "SELECT tl.*, p.name_en as province_name, d.name_en as district_name
                  FROM tracked_leaders tl
                  LEFT JOIN provinces p ON tl.province_id = p.id
                  LEFT JOIN districts d ON tl.district_id = d.id
                  WHERE tl.id IN ($placeholders) AND tl.deleted_at IS NULL
                  ORDER BY tl.name";

    $leaderStmt = db()->prepare($leaderSql);
    $leaderStmt->execute($ids);
    $leaders = $leaderStmt->fetchAll();

    if (count($leaders) < 2) {
        error_response('At least 2 valid leaders are required for comparison', 404);
    }

    // Get performance metrics for each leader
    $performanceSql = "SELECT
        dpp.leader_id,
        COUNT(DISTINCT dpp.id) as detected_posts,
        COUNT(DISTINCT lpm.id) as mentions,
        COALESCE(SUM(dpp.likes), 0) as total_likes,
        COALESCE(SUM(dpp.comments), 0) as total_comments,
        COALESCE(SUM(dpp.shares), 0) as total_shares,
        COALESCE(SUM(dpp.impressions), 0) as total_impressions,
        COALESCE(SUM(CASE WHEN dpp.sentiment = 'positive' THEN 1 ELSE 0 END), 0) as positive_mentions,
        COALESCE(SUM(CASE WHEN dpp.sentiment = 'neutral' THEN 1 ELSE 0 END), 0) as neutral_mentions,
        COALESCE(SUM(CASE WHEN dpp.sentiment = 'negative' THEN 1 ELSE 0 END), 0) as negative_mentions
        FROM detected_public_posts dpp
        LEFT JOIN leader_post_mentions lpm ON lpm.leader_id = dpp.leader_id
        WHERE dpp.leader_id IN ($placeholders) AND dpp.deleted_at IS NULL
        AND dpp.published_at >= ? AND dpp.published_at <= ?
        GROUP BY dpp.leader_id";

    $perfParams = [...$ids, ...$ids, $range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59'];
    $perfStmt = db()->prepare($performanceSql);
    $perfStmt->execute($perfParams);
    $performanceData = $perfStmt->fetchAll();

    // Get platform-wise performance
    $platformSql = "SELECT
        dpp.leader_id,
        dpp.platform,
        COUNT(DISTINCT dpp.id) as detected_posts,
        COALESCE(SUM(dpp.likes), 0) as total_likes,
        COALESCE(SUM(dpp.comments), 0) as total_comments,
        COALESCE(SUM(dpp.shares), 0) as total_shares
        FROM detected_public_posts dpp
        WHERE dpp.leader_id IN ($placeholders) AND dpp.deleted_at IS NULL
        AND dpp.published_at >= ? AND dpp.published_at <= ?
        GROUP BY dpp.leader_id, dpp.platform";

    $platformParams = [...$ids, $range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59'];
    $platformStmt = db()->prepare($platformSql);
    $platformStmt->execute($platformParams);
    $platformData = $platformStmt->fetchAll();

    // Combine data
    $comparison = [];
    foreach ($leaders as $leader) {
        $perf = array_filter($performanceData, fn($p) => $p['leader_id'] == $leader['id']);
        $perf = array_values($perf)[0] ?? [];

        $platforms = array_filter($platformData, fn($p) => $p['leader_id'] == $leader['id']);
        $platforms = array_values($platforms);

        $totalEngagement = ($perf['total_likes'] ?? 0) + ($perf['total_comments'] ?? 0) + ($perf['total_shares'] ?? 0);
        $engagementRate = ($perf['total_impressions'] ?? 0) > 0
            ? round(($totalEngagement / $perf['total_impressions']) * 100, 2)
            : null;

        $comparison[] = [
            'leader' => $leader,
            'performance' => [
                'detected_posts' => (int) ($perf['detected_posts'] ?? 0),
                'mentions' => (int) ($perf['mentions'] ?? 0),
                'total_engagement' => $totalEngagement,
                'likes' => (int) ($perf['total_likes'] ?? 0),
                'comments' => (int) ($perf['total_comments'] ?? 0),
                'shares' => (int) ($perf['total_shares'] ?? 0),
                'available_reach' => (int) ($perf['total_impressions'] ?? 0),
                'engagement_rate' => $engagementRate,
                'positive_mentions' => (int) ($perf['positive_mentions'] ?? 0),
                'neutral_mentions' => (int) ($perf['neutral_mentions'] ?? 0),
                'negative_mentions' => (int) ($perf['negative_mentions'] ?? 0)
            ],
            'platforms' => $platforms
        ];
    }

    success_response('Leader comparison retrieved', [
        'comparison' => $comparison,
        'period' => $range
    ]);
}

error_response('Method not allowed', 405);
