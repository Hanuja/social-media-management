<?php
// GET /api/dashboard/content-stats — owned content pipeline overview.
// Query params: date_from, date_to

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/Post.php';
require_once __DIR__ . '/../../middleware/validation.php';

auth_required();

$dateFrom = validate_date('date_from');
$dateTo   = validate_date('date_to');

$where = '1=1';
$args  = [];
if ($dateFrom) { $where .= ' AND p.created_at::date >= ?'; $args[] = $dateFrom; }
if ($dateTo)   { $where .= ' AND p.created_at::date <= ?'; $args[] = $dateTo; }

$stmt = db()->prepare(
    "SELECT COUNT(*) AS total,
            COUNT(*) FILTER (WHERE p.status='draft') AS drafts,
            COUNT(*) FILTER (WHERE p.status='pending') AS pending,
            COUNT(*) FILTER (WHERE p.status='approved') AS approved,
            COUNT(*) FILTER (WHERE p.status='rejected') AS rejected,
            COUNT(*) FILTER (WHERE p.status='published') AS published,
            COUNT(s.id) AS scheduled
     FROM social_posts p
     LEFT JOIN scheduled_posts s ON s.post_id = p.id AND s.status = 'scheduled'
     WHERE $where"
);
$stmt->execute($args);
$stats = $stmt->fetch();

$stmt2 = db()->prepare(
    "SELECT DATE_TRUNC('day', created_at) AS day, COUNT(*) AS posts
     FROM social_posts WHERE created_at >= NOW() - INTERVAL '30 days'
     GROUP BY 1 ORDER BY 1"
);
$stmt2->execute();

success_response('Content statistics retrieved successfully', [
    'stats'        => $stats,
    'by_status'    => Post::byStatus(),
    'published'    => Post::publishedStats(),
    'by_platform'  => Post::publishedByPlatform(),
    'recent'       => Post::recent(8),
    'daily'        => $stmt2->fetchAll(),
]);
