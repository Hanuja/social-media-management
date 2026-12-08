<?php
// GET /api/hashtag-generator/platforms — content-target platforms with hashtag guidance.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/HashtagGeneratorService.php';

auth_required();
success_response('Platforms retrieved', HashtagGeneratorService::platforms());