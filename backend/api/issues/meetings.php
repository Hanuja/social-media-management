<?php
// GET /api/issues/meetings — public meetings (optionally by category).

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

[$page, $limit] = pagination_params();
success_response('Meetings retrieved', TrendingService::meetings(input_int('category_id') ?: null, $page, $limit));