<?php
// GET /api/leadership-performance/provinces — List provinces
// GET /api/leadership-performance/provinces/{id} — Province performance details

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$pathParts = explode('/', trim($path, '/'));

// Extract province ID if present
$provinceId = null;
if (count($pathParts) >= 4 && is_numeric($pathParts[3])) {
    $provinceId = (int) $pathParts[3];
}

if ($method === 'GET') {
    if ($provinceId) {
        // Get individual province performance details
        $range = resolve_date_range();
        $platform = sanitize_string(input('platform'), 40);

        $sql = "SELECT * FROM provinces WHERE id = ? AND is_active = TRUE";
        $stmt = db()->prepare($sql);
        $stmt->execute([$provinceId]);
        $province = $stmt->fetch();

        if (!$province) {
            error_response('Province not found', 404);
        }

        // Get province performance metrics
        $platformCondition = $platform ? "AND dpp.platform = ?" : "";
        $platformParams = $platform ? [$platform] : [];

        $perfSql = "SELECT
            COUNT(DISTINCT tl.id) as tracked_leaders,
            COUNT(DISTINCT dpp.id) as detected_posts,
            COUNT(DISTINCT lpm.id) as mentions,
            COALESCE(SUM(dpp.likes), 0) as total_likes,
            COALESCE(SUM(dpp.comments), 0) as total_comments,
            COALESCE(SUM(dpp.shares), 0) as total_shares,
            COALESCE(SUM(dpp.impressions), 0) as total_impressions,
            COALESCE(SUM(CASE WHEN dpp.sentiment = 'positive' THEN 1 ELSE 0 END), 0) as positive_mentions,
            COALESCE(SUM(CASE WHEN dpp.sentiment = 'neutral' THEN 1 ELSE 0 END), 0) as neutral_mentions,
            COALESCE(SUM(CASE WHEN dpp.sentiment = 'negative' THEN 1 ELSE 0 END), 0) as negative_mentions
            FROM tracked_leaders tl
            LEFT JOIN detected_public_posts dpp ON dpp.leader_id = tl.id AND dpp.deleted_at IS NULL
            LEFT JOIN leader_post_mentions lpm ON lpm.leader_id = tl.id
            WHERE tl.province_id = ? AND tl.deleted_at IS NULL
            AND dpp.published_at >= ? AND dpp.published_at <= ?
            $platformCondition";

        $params = [$provinceId, $range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59', ...$platformParams];

        $perfStmt = db()->prepare($perfSql);
        $perfStmt->execute($params);
        $performance = $perfStmt->fetch();

        // Get districts in this province
        $districtSql = "SELECT * FROM districts WHERE province_id = ? ORDER BY name_en";
        $districtStmt = db()->prepare($districtSql);
        $districtStmt->execute([$provinceId]);
        $districts = $districtStmt->fetchAll();

        // Get leaders in this province
        $leaderSql = "SELECT id, name, party, position, avatar_url, monitoring_status
                      FROM tracked_leaders
                      WHERE province_id = ? AND deleted_at IS NULL
                      ORDER BY name";
        $leaderStmt = db()->prepare($leaderSql);
        $leaderStmt->execute([$provinceId]);
        $leaders = $leaderStmt->fetchAll();

        $totalEngagement = ($performance['total_likes'] ?? 0) + ($performance['total_comments'] ?? 0) + ($performance['total_shares'] ?? 0);

        success_response('Province performance retrieved', [
            'province' => $province,
            'performance' => [
                'tracked_leaders' => (int) ($performance['tracked_leaders'] ?? 0),
                'detected_posts' => (int) ($performance['detected_posts'] ?? 0),
                'mentions' => (int) ($performance['mentions'] ?? 0),
                'total_engagement' => $totalEngagement,
                'likes' => (int) ($performance['total_likes'] ?? 0),
                'comments' => (int) ($performance['total_comments'] ?? 0),
                'shares' => (int) ($performance['total_shares'] ?? 0),
                'available_reach' => (int) ($performance['total_impressions'] ?? 0),
                'positive_mentions' => (int) ($performance['positive_mentions'] ?? 0),
                'neutral_mentions' => (int) ($performance['neutral_mentions'] ?? 0),
                'negative_mentions' => (int) ($performance['negative_mentions'] ?? 0)
            ],
            'districts' => $districts,
            'leaders' => $leaders,
            'period' => $range
        ]);
    } else {
        // List all provinces
        $sql = "SELECT * FROM provinces WHERE is_active = TRUE ORDER BY name_en";
        $provinces = db()->query($sql)->fetchAll();

        success_response('Provinces retrieved', [
            'provinces' => $provinces,
            'total' => count($provinces)
        ]);
    }
}

error_response('Method not allowed', 405);
