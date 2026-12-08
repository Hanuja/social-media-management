<?php
// /api/issues/government-updates — official government/public-source updates.
// GET: list (category_id, q, page, limit). POST: create (admin). DELETE: remove (admin).
// Every official update must carry a real source name + https source URL.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/IssuesService.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'POST') {
    require_role(['super_admin', 'admin', 'editor']);
    $data = [
        'title' => input('title'),
        'summary' => input('summary'),
        'source_name' => input('source_name'),
        'source_url' => input('source_url'),
        'category_id' => input('category_id'),
        'published_date' => input('published_date'),
    ];
    $row = IssuesService::createGovernmentUpdate($data, (int) $admin['id']);
    ActivityLog::log((int) $admin['id'], 'government_update.create', 'government_update', (int) $row['id'], $row['title']);
    success_response('Government update added', $row, 201);
}

if ($method === 'DELETE') {
    require_role(['super_admin', 'admin']);
    $id = (int) ($_GET['id'] ?? input_int('id'));
    if ($id < 1) error_response('Invalid update ID.', 422);
    IssuesService::deleteGovernmentUpdate($id);
    ActivityLog::log((int) $admin['id'], 'government_update.delete', 'government_update', $id);
    success_response('Government update removed');
}

if ($method !== 'GET') error_response('Method not allowed', 405);
[$page, $limit] = pagination_params();
$q = sanitize_string(input('q'), 200);
success_response('Government updates retrieved', IssuesService::governmentUpdates(input_int('category_id') ?: null, $q ?: null, $page, $limit));