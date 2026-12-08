<?php
// GET /api/dashboard/activities — redacted activity summaries.
// Query params: limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

auth_required();
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    error_response('Method not allowed', 405);
}

$limit = min(50, max(1, input_int('limit', 15)));

success_response('Activities retrieved successfully', [
    'items' => ActivityLog::recent($limit),
]);
