<?php
// GET /api/trending/meetings — public meetings list. POST — admin-entered meeting reference.
// GET query: category_id, page, limit
// POST body: title (required), description, organizer, category_id, location, district,
//            meeting_date, meeting_time, source_url, data_status (demo|synced)

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../middleware/validation.php';
require_once __DIR__ . '/../../services/TrendingService.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = auth_required();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_role(['super_admin', 'admin', 'editor']);
    require_fields(['title']);

    $dataStatus = (string) input('data_status', 'synced');
    if (!in_array($dataStatus, ['demo', 'synced'], true)) $dataStatus = 'synced';

    $stmt = db()->prepare(
        'INSERT INTO public_meetings (title, description, organizer, category_id, location, district, meeting_date, meeting_time, source_url, data_status, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *'
    );
    $stmt->execute([
        sanitize_string(input('title'), 255),
        sanitize_string(input('description'), 2000) ?: null,
        sanitize_string(input('organizer'), 255) ?: null,
        input_int('category_id') ?: null,
        sanitize_string(input('location'), 255) ?: null,
        sanitize_string(input('district'), 120) ?: null,
        validate_date('meeting_date'),
        input('meeting_time') ?: null,
        input('source_url') ?: null,
        $dataStatus,
        (int) $admin['id'],
    ]);
    $meeting = $stmt->fetch();
    ActivityLog::log((int) $admin['id'], 'meeting.create', 'public_meeting', (int) $meeting['id']);
    success_response('Meeting added', $meeting, 201);
}

[$page, $limit] = pagination_params();
success_response('Meetings retrieved', TrendingService::meetings(input_int('category_id') ?: null, $page, $limit));