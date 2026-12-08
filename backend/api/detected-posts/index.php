<?php
// GET /api/detected-posts — searchable, filterable detected post feed.
// Query: q, platform, category_id, language, district, province, status, data_status,
//        leader_id, hashtag, keyword_id, date_from, date_to, exclude_duplicates, page, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../middleware/validation.php';
require_once __DIR__ . '/../../services/DetectedPostService.php';

auth_required();
[$page, $limit] = pagination_params();

$filters = [
    'q' => sanitize_string(input('q'), 200),
    'platform' => input('platform'),
    'category_id' => input_int('category_id'),
    'language' => input('language'),
    'district' => input('district'),
    'province' => input('province'),
    'status' => input('status'),
    'data_status' => input('data_status'),
    'leader_id' => input_int('leader_id'),
    'hashtag' => sanitize_string(input('hashtag'), 180),
    'keyword_id' => input_int('keyword_id'),
    'date_from' => validate_date('date_from'),
    'date_to' => validate_date('date_to'),
    'exclude_duplicates' => input('exclude_duplicates'),
];

$result = DetectedPostService::search(array_filter($filters, static fn($v) => $v !== null && $v !== ''), $page, $limit);
success_response('Detected posts retrieved', $result);