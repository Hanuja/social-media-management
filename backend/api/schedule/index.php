<?php
// GET /api/schedule lists planning and automatic entries. POST explicitly enables an approved post.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/PostScheduleService.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST'], true)) error_response('Method not allowed', 405);
$admin = auth_required();
PostComposer::handle(static function () use ($method, $admin): void {
    if ($method === 'GET') success_response('Scheduled posts retrieved', PostScheduleService::listing($_GET));
    $adminId = PostScheduleService::requireAdmin($admin);
    success_response('Automatic publishing scheduled', PostScheduleService::enableForPost($adminId, PostComposer::request()));
});
