<?php
// GET /api/detected-posts/jobs — recent detection runs (monitoring_jobs).

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';

$admin = require_role(['super_admin', 'admin', 'editor']);
if ($_SERVER['REQUEST_METHOD'] !== 'GET') error_response('Method not allowed', 405);

$limit = (int) ($_GET['limit'] ?? 20);
$limit = max(1, min(100, $limit));
$stmt = db()->prepare('SELECT id, platform, status, posts_found, posts_new, posts_updated, message, triggered_by, started_at, finished_at
    FROM monitoring_jobs ORDER BY id DESC LIMIT ?');
$stmt->execute([$limit]);
success_response('Detection jobs', ['jobs' => $stmt->fetchAll()]);