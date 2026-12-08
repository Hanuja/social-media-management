<?php
// GET /api/leadership-performance/leaders/{id}/engagement — Leader engagement analytics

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
    $periodType = sanitize_string(input('period_type'), 20) ?: 'daily';

    // Validate period type
    $validPeriods = ['daily', 'weekly', 'monthly'];
    if (!in_array($periodType, $validPeriods)) {
        $periodType = 'daily';
    }

    // Build date grouping based on period type
    $dateFormat = match($periodType) {
        'daily' => 'YYYY-MM-DD',
        'weekly' => 'IYYY-"W"IW',
        'monthly' => 'YYYY-MM',
        default => 'YYYY-MM-DD'
    };

    // Get engagement trend data
    $sql = "SELECT
        TO_CHAR(dpp.published_at::date, '$dateFormat') as period,
        COUNT(DISTINCT dpp.id) as posts,
        COALESCE(SUM(dpp.likes), 0) as likes,
        COALESCE(SUM(dpp.comments), 0) as comments,
        COALESCE(SUM(dpp.shares), 0) as shares,
        COALESCE(SUM(dpp.likes + dpp.comments + dpp.shares), 0) as total_engagement
        FROM detected_public_posts dpp
        WHERE dpp.leader_id = ? AND dpp.deleted_at IS NULL
        AND dpp.published_at >= ? AND dpp.published_at <= ?
        GROUP BY period
        ORDER BY period";

    $stmt = db()->prepare($sql);
    $stmt->execute([$leaderId, $range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59']);
    $trendData = $stmt->fetchAll();

    // Get platform-wise engagement
    $platformSql = "SELECT
        dpp.platform,
        COUNT(DISTINCT dpp.id) as posts,
        COALESCE(SUM(dpp.likes), 0) as likes,
        COALESCE(SUM(dpp.comments), 0) as comments,
        COALESCE(SUM(dpp.shares), 0) as shares,
        COALESCE(SUM(dpp.likes + dpp.comments + dpp.shares), 0) as total_engagement
        FROM detected_public_posts dpp
        WHERE dpp.leader_id = ? AND dpp.deleted_at IS NULL
        AND dpp.published_at >= ? AND dpp.published_at <= ?
        GROUP BY dpp.platform
        ORDER BY total_engagement DESC";

    $platformStmt = db()->prepare($platformSql);
    $platformStmt->execute([$leaderId, $range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59']);
    $platformData = $platformStmt->fetchAll();

    success_response('Leader engagement analytics retrieved', [
        'leader_id' => $leaderId,
        'period' => $range,
        'period_type' => $periodType,
        'trend' => $trendData,
        'platforms' => $platformData
    ]);
}

error_response('Method not allowed', 405);
