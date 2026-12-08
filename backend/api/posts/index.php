<?php
// GET /api/posts — list workspace posts. POST /api/posts — create a post.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/PostComposer.php';

auth_required();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $page = PostComposer::handle(static fn() => PostComposer::listing($_GET));
    success_response('Posts retrieved', $page);
}

if ($method === 'POST') {
    $admin = require_role(PostComposer::WRITERS);
    $id = PostComposer::handle(static fn() => PostComposer::create($admin, PostComposer::request()));
    success_response('Post created', ['id' => $id], 201);
}

error_response('Method not allowed', 405);
