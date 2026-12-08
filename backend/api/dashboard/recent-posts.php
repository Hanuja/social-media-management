<?php
// GET /api/dashboard/recent-posts — public monitoring feed with filters & pagination.
// Query params: platform, leader_id, keyword_id, sentiment, status, q, date_from, date_to, page, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/DetectedPost.php';
require_once __DIR__ . '/../../middleware/validation.php';

auth_required();

[$page, $limit, $offset] = pagination_params();

$filters = [
    'platform'   => input('platform'),
    'leader_id'  => input_int('leader_id'),
    'keyword_id' => input_int('keyword_id'),
    'sentiment'  => input('sentiment'),
    'status'     => input('status'),
    'q'          => sanitize_string(input('q'), 200),
    'date_from'  => validate_date('date_from'),
    'date_to'    => validate_date('date_to'),
];

$result = DetectedPost::search(array_filter($filters, fn($v) => $v !== null && $v !== ''), $page, $limit);

success_response('Recent posts retrieved successfully', $result);
