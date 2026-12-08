<?php
// POST /api/hashtags/sync — manual detection pass (official APIs, connected accounts only).

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/DetectionService.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = require_role(['super_admin', 'admin']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);

try {
    $summary = DetectionService::run((int) $admin['id'], 25.0);
    ActivityLog::log((int) $admin['id'], 'hashtag.sync', 'monitoring_job', null,
        'Hashtag detection pass: ' . $summary['posts_new'] . ' new, ' . $summary['posts_updated'] . ' updated');
    success_response('Detection pass completed', $summary);
} catch (DetectionException $error) {
    error_response($error->getMessage(), $error->getCode());
}