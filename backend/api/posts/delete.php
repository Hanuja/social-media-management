<?php
// DELETE|POST /api/posts/delete?id= — delete a draft or rejected post.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/PostComposer.php';

auth_required();
if (!in_array($_SERVER['REQUEST_METHOD'], ['DELETE', 'POST'], true)) error_response('Method not allowed', 405);
$admin = require_role(PostComposer::WRITERS);

PostComposer::handle(static function () use ($admin): void {
    $data = PostComposer::request();
    PostComposer::delete($admin, PostComposer::id($data['id'] ?? null, 'id'));
});
success_response('Post deleted');
