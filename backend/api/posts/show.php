<?php
// GET /api/posts/show?id=

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/PostComposer.php';

auth_required();
if ($_SERVER['REQUEST_METHOD'] !== 'GET') error_response('Method not allowed', 405);

$post = PostComposer::handle(static fn() => PostComposer::detail(PostComposer::id($_GET['id'] ?? null, 'id')));
success_response('Post retrieved', $post);
