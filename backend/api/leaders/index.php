<?php
// GET  /api/leaders — list (?q, ?party, ?page, ?limit)
// POST /api/leaders — create leader

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../middleware/validation.php';
require_once __DIR__ . '/../../models/ActivityLog.php';
require_once __DIR__ . '/../../models/TrackedLeader.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $leaders = TrackedLeader::all(false);

    $q = mb_strtolower(sanitize_string(input('q'), 100) ?? '');
    if ($q) {
        $leaders = array_values(array_filter($leaders, fn($l) =>
            str_contains(mb_strtolower($l['name']), $q) ||
            str_contains(mb_strtolower($l['party'] ?? ''), $q) ||
            str_contains(mb_strtolower($l['position'] ?? ''), $q)));
    }
    $party = input('party');
    if ($party) $leaders = array_values(array_filter($leaders, fn($l) => $l['party'] === $party));

    [$page, $limit] = pagination_params();
    $total = count($leaders);
    $items = array_slice($leaders, ($page - 1) * $limit, $limit);

    success_response('Leaders retrieved', [
        'items' => $items, 'total' => $total, 'page' => $page, 'limit' => $limit,
        'by_party' => TrackedLeader::countsByParty(),
    ]);
}

if ($method === 'POST') {
    require_fields(['name']);

    $name     = sanitize_string(input('name'), 255);
    $party    = sanitize_string(input('party'), 120);
    $position = sanitize_string(input('position'), 160);
    $country  = sanitize_string(input('country'), 120) ?: 'India';
    $avatar   = sanitize_string(input('avatar_url'), 1000);
    $profile  = sanitize_string(input('profile_url'), 1000);

    $stmt = db()->prepare(
        'INSERT INTO tracked_leaders (name, party, position, country, avatar_url, profile_url)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING id'
    );
    $stmt->execute([$name, $party, $position, $country, $avatar, $profile]);
    $id = (int) $stmt->fetchColumn();

    ActivityLog::log((int) $admin['id'], 'leader.add', 'leader', $id, "Started tracking $name");
    success_response('Leader created', ['id' => $id], 201);
}

error_response('Method not allowed', 405);
