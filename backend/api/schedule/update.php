<?php
// POST/PATCH /api/schedule/update — {id, scheduled_for?, auto_publish?}.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/PostScheduleService.php';

if (!in_array($_SERVER['REQUEST_METHOD'] ?? '', ['POST', 'PATCH'], true)) error_response('Method not allowed', 405);
$admin = auth_required();
PostComposer::handle(static function () use ($admin): void {
    $adminId = PostScheduleService::requireAdmin($admin);
    success_response('Schedule updated', PostScheduleService::update($adminId, PostComposer::request()));
});
