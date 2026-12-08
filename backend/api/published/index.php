<?php
// GET /api/published — published posts with engagement (?platform, ?page, ?limit)

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../middleware/validation.php';

auth_required();

[$page, $limit] = pagination_params();

$where = ['1=1'];
$args  = [];
if (input('platform')) { $where[] = 'pp.platform = ?'; $args[] = input('platform'); }
if (validate_date('date_from')) { $where[] = 'pp.published_at::date >= ?'; $args[] = validate_date('date_from'); }
if (validate_date('date_to'))   { $where[] = 'pp.published_at::date <= ?'; $args[] = validate_date('date_to'); }
$whereSql = implode(' AND ', $where);

$count = db()->prepare("SELECT COUNT(*) FROM published_posts pp WHERE $whereSql");
$count->execute($args);
$total = (int) $count->fetchColumn();

$stmt = db()->prepare(
    "SELECT pp.*, p.title, p.content, a.account_name, a.handle
     FROM published_posts pp
     LEFT JOIN social_posts p ON p.id = pp.post_id
     LEFT JOIN social_accounts a ON a.id = pp.account_id
     WHERE $whereSql
     ORDER BY pp.published_at DESC
     LIMIT $limit OFFSET " . ($page - 1) * $limit
);
$stmt->execute($args);

success_response('Published posts retrieved', [
    'items' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit,
]);
