<?php
// GET /api/dashboard/upcoming-posts — scheduled content queue.
// Query params: page, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/Post.php';
require_once __DIR__ . '/../../middleware/validation.php';

auth_required();

[$page, $limit] = pagination_params();
$limit = min($limit, 50);

$total = (int) db()->query(
    "SELECT COUNT(*) FROM scheduled_posts s
     JOIN social_posts p ON p.id = s.post_id
     WHERE s.status = 'scheduled' AND s.scheduled_for > NOW()"
)->fetchColumn();

$stmt = db()->prepare(
    "SELECT s.*, p.content, p.title, a.account_name, a.platform, a.handle
     FROM scheduled_posts s
     JOIN social_posts p ON p.id = s.post_id
     JOIN social_accounts a ON a.id = p.account_id
     WHERE s.status = 'scheduled' AND s.scheduled_for > NOW()
     ORDER BY s.scheduled_for ASC
     LIMIT $limit OFFSET " . ($page - 1) * $limit
);
$stmt->execute();

success_response('Upcoming posts retrieved successfully', [
    'items' => $stmt->fetchAll(),
    'total' => $total,
    'page'  => $page,
    'limit' => $limit,
]);
