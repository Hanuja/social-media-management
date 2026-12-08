<?php
// GET /api/leadership-performance/leaders — List leaders with performance summary
// GET /api/leadership-performance/leaders/{id} — Individual leader details

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$pathParts = explode('/', trim($path, '/'));

// Extract leader ID if present
$leaderId = null;
if (count($pathParts) >= 4 && is_numeric($pathParts[3])) {
    $leaderId = (int) $pathParts[3];
}

if ($method === 'GET') {
    if ($leaderId) {
        // Get individual leader details
        $range = resolve_date_range();

        $sql = "SELECT
            tl.*,
            p.name_en as province_name,
            d.name_en as district_name,
            (SELECT COUNT(*) FROM tracked_keywords tk WHERE tk.leader_id = tl.id AND tk.is_active = TRUE) as keyword_count
            FROM tracked_leaders tl
            LEFT JOIN provinces p ON tl.province_id = p.id
            LEFT JOIN districts d ON tl.district_id = d.id
            WHERE tl.id = ? AND tl.deleted_at IS NULL";

        $stmt = db()->prepare($sql);
        $stmt->execute([$leaderId]);
        $leader = $stmt->fetch();

        if (!$leader) {
            error_response('Leader not found', 404);
        }

        // Get leader's performance metrics for the selected period
        $performanceSql = "SELECT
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
            WHERE dpp.leader_id = ? AND dpp.deleted_at IS NULL
            AND dpp.published_at >= ? AND dpp.published_at <= ?";

        $perfStmt = db()->prepare($performanceSql);
        $perfStmt->execute([$leaderId, $range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59']);
        $performance = $perfStmt->fetch();

        // Get leader's keywords
        $keywordSql = "SELECT keyword, platform, is_active FROM tracked_keywords WHERE leader_id = ? ORDER BY keyword";
        $keywordStmt = db()->prepare($keywordSql);
        $keywordStmt->execute([$leaderId]);
        $keywords = $keywordStmt->fetchAll();

        // Get connected social accounts if any
        $accountSql = "SELECT sa.id, sa.platform, sa.account_name, sa.handle, sa.status, sa.followers_count
                       FROM social_accounts sa
                       WHERE sa.account_name ILIKE ? OR sa.handle ILIKE ?
                       LIMIT 5";
        $accountStmt = db()->prepare($accountSql);
        $searchTerm = '%' . $leader['name'] . '%';
        $accountStmt->execute([$searchTerm, $searchTerm]);
        $accounts = $accountStmt->fetchAll();

        $totalEngagement = ($performance['total_likes'] ?? 0) + ($performance['total_comments'] ?? 0) + ($performance['total_shares'] ?? 0);
        $engagementRate = $performance['total_impressions'] > 0
            ? round(($totalEngagement / $performance['total_impressions']) * 100, 2)
            : null;

        success_response('Leader details retrieved', [
            'leader' => $leader,
            'performance' => [
                'detected_posts' => (int) ($performance['detected_posts'] ?? 0),
                'mentions' => (int) ($performance['mentions'] ?? 0),
                'total_engagement' => $totalEngagement,
                'likes' => (int) ($performance['total_likes'] ?? 0),
                'comments' => (int) ($performance['total_comments'] ?? 0),
                'shares' => (int) ($performance['total_shares'] ?? 0),
                'reach' => (int) ($performance['total_impressions'] ?? 0),
                'engagement_rate' => $engagementRate,
                'positive_mentions' => (int) ($performance['positive_mentions'] ?? 0),
                'neutral_mentions' => (int) ($performance['neutral_mentions'] ?? 0),
                'negative_mentions' => (int) ($performance['negative_mentions'] ?? 0)
            ],
            'keywords' => $keywords,
            'connected_accounts' => $accounts,
            'period' => $range
        ]);
    } else {
        // List all leaders with summary
        $range = resolve_date_range();
        $provinceId = input_int('province_id');
        $districtId = input_int('district_id');
        $platform = sanitize_string(input('platform'), 40);

        $conditions = ['tl.deleted_at IS NULL'];
        $params = [];

        if ($provinceId) {
            $conditions[] = 'tl.province_id = ?';
            $params[] = $provinceId;
        }

        if ($districtId) {
            $conditions[] = 'tl.district_id = ?';
            $params[] = $districtId;
        }

        $whereClause = implode(' AND ', $conditions);

        $sql = "SELECT
            tl.id,
            tl.name,
            tl.party,
            tl.position,
            tl.political_organization,
            tl.designation,
            tl.avatar_url,
            p.name_en as province_name,
            d.name_en as district_name,
            tl.monitoring_status,
            tl.is_active
            FROM tracked_leaders tl
            LEFT JOIN provinces p ON tl.province_id = p.id
            LEFT JOIN districts d ON tl.district_id = d.id
            WHERE $whereClause
            ORDER BY tl.name";

        $stmt = db()->prepare($sql);
        $stmt->execute($params);
        $leaders = $stmt->fetchAll();

        success_response('Leaders retrieved', [
            'leaders' => $leaders,
            'total' => count($leaders)
        ]);
    }
}

error_response('Method not allowed', 405);
