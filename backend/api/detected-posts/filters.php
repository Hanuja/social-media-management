<?php
// GET /api/detected-posts/filters — available filter options (platforms, categories, districts…).

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/DetectedPostService.php';

auth_required();
success_response('Filter options retrieved', DetectedPostService::filtersMeta());