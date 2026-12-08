<?php
// GET /api/detected-posts/stats — dashboard statistics, all from PostgreSQL records.
// Accepts the same filters as the feed.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../middleware/validation.php';
require_once __DIR__ . '/../../services/DetectedPostService.php';

auth_required();

$filters = [
    'q' => sanitize_string(input('q'), 200),
    'platform' => input('platform'),
    'category_id' => input_int('category_id'),
    'language' => input('language'),
    'district' => input('district'),
    'province' => input('province'),
    'status' => input('status'),
    'data_status' => input('data_status'),
    'date_from' => validate_date('date_from'),
    'date_to' => validate_date('date_to'),
];

success_response('Detected post statistics retrieved', DetectedPostService::stats(array_filter($filters, static fn($v) => $v !== null && $v !== '')));