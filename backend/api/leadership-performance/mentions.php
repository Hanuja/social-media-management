<?php
// GET /api/leadership-performance/leaders/{id}/mentions — Leader mention analytics

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$pathParts = explode('/', trim($path, '/'));

// Extract leader ID
$leaderId = null;
if (count($pathParts) >= 5 && is_numeric($pathParts[3])) {
    $leaderId = (int) $pathParts[3];
}

if ($method === 'GET' && $leaderId) {
    $range = resolve_date_range();
    $sentiment = sanitize_string(input('sentiment'), 20);
    $platform = sanitize_string(input('platform'), 40);

    // Build conditions
    $conditions = ['dpp.leader_id = ?', 'dpp.deleted_at IS NULL'];
    $params = [$leaderId];

    if ($sentiment && in_array($sentiment, ['positive', 'neutral', 'negative'])) {
        $conditions[] = 'dpp.sentiment = ?';
        $params[] = $sentiment;
    }

    if ($platform) {
        $conditions[] = 'dpp.platform = ?';
        $params[] = $platform;
    }

    $conditions[] = 'dpp.published_at >= ?';
    $conditions[] = 'dpp.published_at <= ?';
    $params[] = $range['from'] . ' 00:00:00';
    $params[] = $range['to'] . ' 23:59:59';

    $whereClause = implode(' AND ', $conditions);

    // Get mention trend
    $trendSql = "SELECT
        DATE(dpp.published_at) as date,
        COUNT(DISTINCT dpp.id) as mentions,
        COALESCE(SUM(dpp.likes + dpp.comments + dpp.shares), 0) as engagement
        FROM detected_public_posts dpp
        WHERE $whereClause
        GROUP BY DATE(dpp.published_at)
        ORDER BY date";

    $trendStmt = db()->prepare($trendSql);
    $trendStmt->execute($params);
    $trendData = $trendStmt->fetchAll();

    // Get top mentioning posts
    [$page, $limit, $offset] = pagination_params();

    $postsSql = "SELECT
        dpp.id,
        dpp.platform,
        dpp.author_name,
        dpp.author_handle,
        dpp.content,
        dpp.post_url,
        dpp.sentiment,
        dpp.likes,
        dpp.comments,
        dpp.shares,
        dpp.published_at,
        lpm.matched_keyword
        FROM detected_public_posts dpp
        LEFT JOIN leader_post_mentions lpm ON lpm.post_id = dpp.id
        WHERE $whereClause
        ORDER BY dpp.published_at DESC
        LIMIT ? OFFSET ?";

    $postsParams = [...$params, $limit, $offset];
    $postsStmt = db()->prepare($postsSql);
    $postsStmt->execute($postsParams);
    $posts = $postsStmt->fetchAll();

    // Get total count
    $countSql = "SELECT COUNT(DISTINCT dpp.id) FROM detected_public_posts dpp WHERE $whereClause";
    $countStmt = db()->prepare($countSql);
    $countStmt->execute($params);
    $total = (int) $countStmt->fetchColumn();

    // Get most used keywords
    $keywordSql = "SELECT
        lpm.matched_keyword,
        COUNT(DISTINCT lpm.id) as mention_count
        FROM leader_post_mentions lpm
        JOIN detected_public_posts dpp ON lpm.post_id = dpp.id
        WHERE lpm.leader_id = ? AND dpp.deleted_at IS NULL
        AND dpp.published_at >= ? AND dpp.published_at <= ?
        GROUP BY lpm.matched_keyword
        ORDER BY mention_count DESC
        LIMIT 10";

    $keywordStmt = db()->prepare($keywordSql);
    $keywordStmt->execute([$leaderId, $range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59']);
    $keywords = $keywordStmt->fetchAll();

    success_response('Leader mention analytics retrieved', [
        'leader_id' => $leaderId,
        'period' => $range,
        'filters' => [
            'sentiment' => $sentiment,
            'platform' => $platform
        ],
        'trend' => $trendData,
        'posts' => $posts,
        'pagination' => [
            'total' => $total,
            'page' => $page,
            'limit' => $limit
        ],
        'top_keywords' => $keywords
    ]);
}

error_response('Method not allowed', 405);
