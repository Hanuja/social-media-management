<?php
// GET /api/issues/category — full category detail: stats, timeline, terms, meetings, official updates.
// Query: slug (required), range, platform, include_demo

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/IssuesService.php';

auth_required();

$slug = sanitize_string(input('slug'), 80);
if (!$slug) error_response('Category slug is required.', 422);
$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);

success_response('Category detail retrieved', IssuesService::categoryDetail($slug, $range, $platform, $includeDemo));