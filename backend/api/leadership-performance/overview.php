<?php
// GET /api/leadership-performance/overview — Leadership Performance Overview KPIs

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $range = resolve_date_range();
    $provinceId = input_int('province_id');
    $districtId = input_int('district_id');
    $leaderId = input_int('leader_id');
    $platform = sanitize_string(input('platform'), 40);
    $sentiment = sanitize_string(input('sentiment'), 20);

    // Build WHERE conditions
    $conditions = ['dpp.deleted_at IS NULL'];
    $params = [];

    if ($provinceId) {
        $conditions[] = 'tl.province_id = ?';
        $params[] = $provinceId;
    }

    if ($districtId) {
        $conditions[] = 'tl.district_id = ?';
        $params[] = $districtId;
    }

    if ($leaderId) {
        $conditions[] = 'tl.id = ?';
        $params[] = $leaderId;
    }

    if ($platform) {
        $conditions[] = 'dpp.platform = ?';
        $params[] = $platform;
    }

    if ($sentiment && in_array($sentiment, ['positive', 'neutral', 'negative'])) {
        $conditions[] = 'dpp.sentiment = ?';
        $params[] = $sentiment;
    }

    $whereClause = implode(' AND ', $conditions);
    $dateCondition = "dpp.published_at >= ? AND dpp.published_at <= ?";
    $fullWhere = $whereClause ? "WHERE $whereClause AND $dateCondition" : "WHERE $dateCondition";

    // Current period params
    $currentParams = [...$params, $range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59'];

    // Previous period params
    $prevParams = [...$params, $range['prev_from'] . ' 00:00:00', $range['prev_to'] . ' 23:59:59'];

    // Get total tracked leaders
    $leaderConditions = ['tl.deleted_at IS NULL'];
    $leaderParams = [];
    if ($provinceId) {
        $leaderConditions[] = 'tl.province_id = ?';
        $leaderParams[] = $provinceId;
    }
    if ($districtId) {
        $leaderConditions[] = 'tl.district_id = ?';
        $leaderParams[] = $districtId;
    }
    $leaderWhere = implode(' AND ', $leaderConditions);

    $leaderSql = "SELECT COUNT(*) FROM tracked_leaders tl WHERE $leaderWhere";
    $totalLeaders = db()->prepare($leaderSql);
    $totalLeaders->execute($leaderParams);
    $totalLeadersCount = (int) $totalLeaders->fetchColumn();

    // Current period metrics
    $sql = "SELECT
        COUNT(DISTINCT dpp.id) as total_detected_posts,
        COUNT(DISTINCT lpm.id) as total_mentions,
        COALESCE(SUM(dpp.likes), 0) as total_likes,
        COALESCE(SUM(dpp.comments), 0) as total_comments,
        COALESCE(SUM(dpp.shares), 0) as total_shares,
        COALESCE(SUM(dpp.impressions), 0) as total_impressions,
        COALESCE(SUM(CASE WHEN dpp.sentiment = 'positive' THEN 1 ELSE 0 END), 0) as positive_mentions,
        COALESCE(SUM(CASE WHEN dpp.sentiment = 'neutral' THEN 1 ELSE 0 END), 0) as neutral_mentions,
        COALESCE(SUM(CASE WHEN dpp.sentiment = 'negative' THEN 1 ELSE 0 END), 0) as negative_mentions
        FROM detected_public_posts dpp
        LEFT JOIN tracked_leaders tl ON dpp.leader_id = tl.id
        LEFT JOIN leader_post_mentions lpm ON lpm.leader_id = tl.id
        $fullWhere";

    $stmt = db()->prepare($sql);
    $stmt->execute($currentParams);
    $current = $stmt->fetch();

    // Previous period metrics
    $prevSql = str_replace($range['from'] . ' 00:00:00', $range['prev_from'] . ' 00:00:00', $sql);
    $prevSql = str_replace($range['to'] . ' 23:59:59', $range['prev_to'] . ' 23:59:59', $prevSql);

    $prevStmt = db()->prepare($prevSql);
    $prevStmt->execute($prevParams);
    $previous = $prevStmt->fetch();

    // Calculate totals and changes
    $totalEngagement = ($current['total_likes'] ?? 0) + ($current['total_comments'] ?? 0) + ($current['total_shares'] ?? 0);
    $prevEngagement = ($previous['total_likes'] ?? 0) + ($previous['total_comments'] ?? 0) + ($previous['total_shares'] ?? 0);

    $kpis = [
        'total_tracked_leaders' => [
            'value' => $totalLeadersCount,
            'previous' => $totalLeadersCount, // No change for static count
            'change' => 0.0,
            'label' => 'Total Tracked Leaders'
        ],
        'total_detected_posts' => [
            'value' => (int) ($current['total_detected_posts'] ?? 0),
            'previous' => (int) ($previous['total_detected_posts'] ?? 0),
            'change' => pct_change((int) ($current['total_detected_posts'] ?? 0), (int) ($previous['total_detected_posts'] ?? 0)),
            'label' => 'Total Detected Posts'
        ],
        'total_mentions' => [
            'value' => (int) ($current['total_mentions'] ?? 0),
            'previous' => (int) ($previous['total_mentions'] ?? 0),
            'change' => pct_change((int) ($current['total_mentions'] ?? 0), (int) ($previous['total_mentions'] ?? 0)),
            'label' => 'Total Public Mentions'
        ],
        'total_engagement' => [
            'value' => $totalEngagement,
            'previous' => $prevEngagement,
            'change' => pct_change($totalEngagement, $prevEngagement),
            'label' => 'Total Engagement'
        ],
        'total_likes' => [
            'value' => (int) ($current['total_likes'] ?? 0),
            'previous' => (int) ($previous['total_likes'] ?? 0),
            'change' => pct_change((int) ($current['total_likes'] ?? 0), (int) ($previous['total_likes'] ?? 0)),
            'label' => 'Total Likes'
        ],
        'total_comments' => [
            'value' => (int) ($current['total_comments'] ?? 0),
            'previous' => (int) ($previous['total_comments'] ?? 0),
            'change' => pct_change((int) ($current['total_comments'] ?? 0), (int) ($previous['total_comments'] ?? 0)),
            'label' => 'Total Comments'
        ],
        'total_shares' => [
            'value' => (int) ($current['total_shares'] ?? 0),
            'previous' => (int) ($previous['total_shares'] ?? 0),
            'change' => pct_change((int) ($current['total_shares'] ?? 0), (int) ($previous['total_shares'] ?? 0)),
            'label' => 'Total Shares'
        ],
        'available_reach' => [
            'value' => (int) ($current['total_impressions'] ?? 0),
            'previous' => (int) ($previous['total_impressions'] ?? 0),
            'change' => pct_change((int) ($current['total_impressions'] ?? 0), (int) ($previous['total_impressions'] ?? 0)),
            'label' => 'Available Reach (Impressions)'
        ],
        'positive_mentions' => [
            'value' => (int) ($current['positive_mentions'] ?? 0),
            'previous' => (int) ($previous['positive_mentions'] ?? 0),
            'change' => pct_change((int) ($current['positive_mentions'] ?? 0), (int) ($previous['positive_mentions'] ?? 0)),
            'label' => 'Positive Mentions'
        ],
        'neutral_mentions' => [
            'value' => (int) ($current['neutral_mentions'] ?? 0),
            'previous' => (int) ($previous['neutral_mentions'] ?? 0),
            'change' => pct_change((int) ($current['neutral_mentions'] ?? 0), (int) ($previous['neutral_mentions'] ?? 0)),
            'label' => 'Neutral Mentions'
        ],
        'negative_mentions' => [
            'value' => (int) ($current['negative_mentions'] ?? 0),
            'previous' => (int) ($previous['negative_mentions'] ?? 0),
            'change' => pct_change((int) ($current['negative_mentions'] ?? 0), (int) ($previous['negative_mentions'] ?? 0)),
            'label' => 'Negative Mentions'
        ]
    ];

    success_response('Leadership performance overview retrieved', [
        'period' => $range,
        'filters' => [
            'province_id' => $provinceId,
            'district_id' => $districtId,
            'leader_id' => $leaderId,
            'platform' => $platform,
            'sentiment' => $sentiment
        ],
        'kpis' => $kpis,
        'last_updated' => (new DateTime())->format('Y-m-d H:i:s')
    ]);
}

error_response('Method not allowed', 405);
