<?php
// GET /api/analytics/post-timeline?id={published_post_id}

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/AnalyticsService.php';

auth_required();

$id = input_int('id');
if (!$id) error_response('Validation failed', 422, ['id' => 'required']);

$res = AnalyticsService::postTimeline($id);
if (!$res) error_response('Published post not found', 404);

success_response('Post timeline retrieved', $res);
