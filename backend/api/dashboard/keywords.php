<?php
// GET /api/dashboard/keywords — tracked keywords for filters.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';

auth_required();

$items = db()->query(
    'SELECT k.*, l.name AS leader_name FROM tracked_keywords k
     LEFT JOIN tracked_leaders l ON l.id = k.leader_id
     ORDER BY k.keyword'
)->fetchAll();

success_response('Keywords retrieved successfully', ['items' => $items]);
