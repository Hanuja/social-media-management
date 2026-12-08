<?php
// POST /api/detected-posts/sync — run one detection pass across connected live accounts.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/DetectionService.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = require_role(['super_admin', 'admin']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);

try {
    $summary = DetectionService::run((int) $admin['id'], 25.0);
    ActivityLog::log((int) $admin['id'], 'detected_post.sync', 'monitoring_job', null,
        'Detection pass: ' . $summary['posts_new'] . ' new, ' . $summary['posts_updated'] . ' updated');
    success_response('Detection pass completed', $summary);
} catch (DetectionException $error) {
    error_response($error->getMessage(), $error->getCode());
}