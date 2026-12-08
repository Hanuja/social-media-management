<?php
// GET /api/dashboard/leaders — tracked leaders with post stats.
// Query params: party, q, page, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/TrackedLeader.php';
require_once __DIR__ . '/../../middleware/validation.php';

auth_required();

$leaders = TrackedLeader::all();

$party = input('party');
$q     = sanitize_string(input('q'), 100);
if ($party) $leaders = array_values(array_filter($leaders, fn($l) => $l['party'] === $party));
if ($q) {
    $ql = mb_strtolower($q);
    $leaders = array_values(array_filter($leaders, fn($l) =>
        str_contains(mb_strtolower($l['name']), $ql) ||
        str_contains(mb_strtolower($l['party'] ?? ''), $ql) ||
        str_contains(mb_strtolower($l['position'] ?? ''), $ql)
    ));
}

[$page, $limit] = pagination_params();
$total = count($leaders);
$items = array_slice($leaders, ($page - 1) * $limit, $limit);

success_response('Tracked leaders retrieved successfully', [
    'items'         => $items,
    'total'         => $total,
    'page'          => $page,
    'limit'         => $limit,
    'by_party'      => TrackedLeader::countsByParty(),
]);
