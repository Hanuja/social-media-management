<?php
// GET /api/hashtag-generator/languages — supported generation languages.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/HashtagGeneratorService.php';

auth_required();
success_response('Languages retrieved', HashtagGeneratorService::languages());