<?php
// GET  /api/keywords — list (?q, ?leader_id, ?page, ?limit)
// POST /api/keywords — create { keyword, leader_id? }

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../middleware/validation.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

auth_required();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $where = ['1=1'];
    $args  = [];
    $q = sanitize_string(input('q'), 100);
    if ($q) { $where[] = 'k.keyword ILIKE ?'; $args[] = "%$q%"; }
    if (input('leader_id')) { $where[] = 'k.leader_id = ?'; $args[] = (int) input('leader_id'); }
    if (input('is_active') !== null && input('is_active') !== '') {
        $where[] = 'k.is_active = ?'; $args[] = filter_var(input('is_active'), FILTER_VALIDATE_BOOLEAN) ? 'TRUE' : 'FALSE';
    }
    $whereSql = implode(' AND ', $where);

    $stmt = db()->prepare(
        "SELECT k.*, l.name AS leader_name,
                (SELECT COUNT(*) FROM detected_public_posts d WHERE d.keyword_id = k.id) AS detections,
                (SELECT MAX(d.detected_at) FROM detected_public_posts d WHERE d.keyword_id = k.id) AS last_detected_at
         FROM tracked_keywords k
         LEFT JOIN tracked_leaders l ON l.id = k.leader_id
         WHERE $whereSql ORDER BY k.keyword"
    );
    $stmt->execute($args);
    $items = $stmt->fetchAll();

    [$page, $limit] = pagination_params();
    $total = count($items);
    $items = array_slice($items, ($page - 1) * $limit, $limit);

    success_response('Keywords retrieved', [
        'items' => $items, 'total' => $total, 'page' => $page, 'limit' => $limit,
    ]);
}

if ($method === 'POST') {
    require_fields(['keyword']);

    $keyword  = sanitize_string(input('keyword'), 255);
    $leaderId = input_int('leader_id');
    $isActive = input('is_active');
    $active   = $isActive === null ? true : filter_var($isActive, FILTER_VALIDATE_BOOLEAN);

    if ($leaderId) {
        $chk = db()->prepare('SELECT id FROM tracked_leaders WHERE id = ?');
        $chk->execute([$leaderId]);
        if (!$chk->fetch()) error_response('Validation failed', 422, ['leader_id' => 'leader not found']);
    }

    $stmt = db()->prepare(
        'INSERT INTO tracked_keywords (keyword, leader_id, is_active) VALUES (?, ?, ?)
         ON CONFLICT (keyword, leader_id) DO UPDATE SET is_active = EXCLUDED.is_active
         RETURNING id'
    );
    $stmt->execute([$keyword, $leaderId, $active ? 'TRUE' : 'FALSE']);
    $id = (int) $stmt->fetchColumn();

    ActivityLog::log(null, 'keyword.add', 'keyword', $id, "Tracking keyword \"$keyword\"");
    success_response('Keyword saved', ['id' => $id], 201);
}

error_response('Method not allowed', 405);
