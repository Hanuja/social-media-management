<?php
// GET /api/hashtag-generator/sectors — issue sectors available for generation/classification.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/HashtagGeneratorService.php';

auth_required();
success_response('Sectors retrieved', HashtagGeneratorService::sectors());