<?php
// GET /api/issues/timeline — recorded issue timeline events.
// Query: category_id, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/IssuesService.php';

auth_required();

$limit = max(1, min(200, (int) input('limit', 50)));
success_response('Issue timeline retrieved', [
    'timeline' => IssuesService::timeline(input_int('category_id') ?: null, $limit),
]);