<?php
// GET /api/leadership-performance/leaders/{id}/sentiment — Leader sentiment analytics
// POST /api/leadership-performance/sentiment/{id}/review — Review/correct sentiment

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/date_range.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$pathParts = explode('/', trim($path, '/'));

// Extract leader ID or sentiment record ID
$leaderId = null;
$sentimentId = null;

if (count($pathParts) >= 5) {
    if (is_numeric($pathParts[3]) && $pathParts[4] === 'sentiment') {
        $leaderId = (int) $pathParts[3];
    } elseif ($pathParts[3] === 'sentiment' && is_numeric($pathParts[4])) {
        $sentimentId = (int) $pathParts[4];
    }
}

if ($method === 'GET' && $leaderId) {
    $range = resolve_date_range();

    // Get sentiment distribution
    $distSql = "SELECT
        dpp.sentiment,
        COUNT(DISTINCT dpp.id) as count
        FROM detected_public_posts dpp
        WHERE dpp.leader_id = ? AND dpp.deleted_at IS NULL
        AND dpp.published_at >= ? AND dpp.published_at <= ?
        GROUP BY dpp.sentiment";

    $distStmt = db()->prepare($distSql);
    $distStmt->execute([$leaderId, $range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59']);
    $distribution = $distStmt->fetchAll();

    // Get sentiment trend
    $trendSql = "SELECT
        DATE(dpp.published_at) as date,
        COUNT(CASE WHEN dpp.sentiment = 'positive' THEN 1 END) as positive,
        COUNT(CASE WHEN dpp.sentiment = 'neutral' THEN 1 END) as neutral,
        COUNT(CASE WHEN dpp.sentiment = 'negative' THEN 1 END) as negative
        FROM detected_public_posts dpp
        WHERE dpp.leader_id = ? AND dpp.deleted_at IS NULL
        AND dpp.published_at >= ? AND dpp.published_at <= ?
        GROUP BY DATE(dpp.published_at)
        ORDER BY date";

    $trendStmt = db()->prepare($trendSql);
    $trendStmt->execute([$leaderId, $range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59']);
    $trendData = $trendStmt->fetchAll();

    // Get sentiment records for review
    [$page, $limit, $offset] = pagination_params();

    $recordsSql = "SELECT
        lsr.*,
        dpp.content,
        dpp.platform,
        dpp.author_name,
        a.name as reviewer_name
        FROM leader_sentiment_records lsr
        LEFT JOIN detected_public_posts dpp ON lsr.post_id = dpp.id
        LEFT JOIN admins a ON lsr.reviewed_by = a.id
        WHERE lsr.leader_id = ?
        ORDER BY lsr.created_at DESC
        LIMIT ? OFFSET ?";

    $recordsStmt = db()->prepare($recordsSql);
    $recordsStmt->execute([$leaderId, $limit, $offset]);
    $records = $recordsStmt->fetchAll();

    // Get total count
    $countSql = "SELECT COUNT(*) FROM leader_sentiment_records WHERE leader_id = ?";
    $countStmt = db()->prepare($countSql);
    $countStmt->execute([$leaderId]);
    $total = (int) $countStmt->fetchColumn();

    success_response('Leader sentiment analytics retrieved', [
        'leader_id' => $leaderId,
        'period' => $range,
        'distribution' => $distribution,
        'trend' => $trendData,
        'records' => $records,
        'pagination' => [
            'total' => $total,
            'page' => $page,
            'limit' => $limit
        ]
    ]);
}

if ($method === 'POST' && $sentimentId && str_ends_with($path, '/review')) {
    // Review/correct sentiment
    require_fields(['sentiment']);

    $newSentiment = sanitize_string(input('sentiment'), 20);
    $reviewNotes = sanitize_string(input('review_notes'), 2000);

    $validSentiments = ['positive', 'neutral', 'negative', 'unclassified'];
    if (!in_array($newSentiment, $validSentiments)) {
        error_response('Invalid sentiment value', 422);
    }

    $sql = "UPDATE leader_sentiment_records
            SET sentiment = ?,
                reviewed_by = ?,
                reviewed_at = NOW(),
                review_notes = ?,
                is_corrected = TRUE,
                updated_at = NOW()
            WHERE id = ?
            RETURNING *";

    $stmt = db()->prepare($sql);
    $stmt->execute([$newSentiment, $admin['id'], $reviewNotes, $sentimentId]);
    $updated = $stmt->fetch();

    if (!$updated) {
        error_response('Sentiment record not found', 404);
    }

    success_response('Sentiment reviewed', ['record' => $updated]);
}

error_response('Method not allowed', 405);
