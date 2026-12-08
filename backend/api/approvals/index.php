<?php
// GET /api/approvals — review queue. POST — { post_id, action: 'approved'|'rejected', comment? }.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/PostComposer.php';

auth_required();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $items = PostComposer::handle(static fn() => PostComposer::approvalListing($_GET['status'] ?? 'pending'));
    success_response('Approvals retrieved', ['items' => $items]);
}

if ($method === 'POST') {
    $admin = require_role(PostComposer::REVIEWERS);
    $result = PostComposer::handle(static fn() => PostComposer::review($admin, PostComposer::request()));
    success_response('Post ' . $result['status'], $result);
}

error_response('Method not allowed', 405);
