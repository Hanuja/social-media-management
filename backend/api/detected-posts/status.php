<?php
// POST /api/detected-posts/{id}/status — admin review status update.
// Body: status (new|reviewed|relevant|irrelevant|archived|verified|flagged|dismissed)

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/DetectedPostService.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = require_role(['super_admin', 'admin', 'editor']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);

$id = (int) ($_GET['id'] ?? input_int('id'));
if ($id < 1) error_response('Invalid post ID.', 422);
$status = (string) input('status', '');

$result = DetectedPostService::updateStatus($id, $status, (int) $admin['id']);
ActivityLog::log((int) $admin['id'], 'detected_post.review', 'detected_post', $id, 'Review status: ' . $status);
success_response('Review status updated', $result);