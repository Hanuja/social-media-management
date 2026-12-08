<?php
// /api/hashtags/monitoring
// GET  — monitoring configuration + last/next scheduled run.
// POST — {action: start|stop} or configuration update {frequency_minutes, platforms, category_ids}.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../helpers/settings.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    auth_required();
    $frequency = max(5, (int) setting_get('monitoring_frequency_minutes', '60'));
    $lastRun = setting_get('monitoring_last_run_at');
    $nextRun = null;
    if ($lastRun && ($ts = strtotime($lastRun)) !== false) $nextRun = gmdate('c', $ts + $frequency * 60);
    success_response('Monitoring configuration retrieved', [
        'enabled' => setting_get('monitoring_enabled', '1') === '1',
        'frequency_minutes' => $frequency,
        'platforms' => setting_json('monitoring_platforms', ['facebook', 'instagram', 'youtube']),
        'category_ids' => setting_json('monitoring_category_ids', []),
        'supported_platforms' => ['facebook', 'instagram', 'youtube'],
        'unavailable_platforms' => ['x' => 'X API detection requires a subscription with search/read access; no X connection is configured.'],
        'last_run_at' => $lastRun,
        'last_success_at' => setting_get('monitoring_last_success_at'),
        'next_run_at' => $nextRun,
        'runner_command' => 'php backend/database/run-detection.php (requires RUN_DETECTION=1 in the task environment)',
    ]);
}

$admin = require_role(['super_admin', 'admin']);
if ($method !== 'POST') error_response('Method not allowed', 405);

$action = input('action');
if ($action === 'start' || $action === 'stop') {
    setting_set('monitoring_enabled', $action === 'start' ? '1' : '0');
    ActivityLog::log((int) $admin['id'], 'monitoring.' . $action, 'monitoring_config', null, 'Scheduled hashtag monitoring ' . $action . 'ed');
    success_response('Monitoring ' . ($action === 'start' ? 'started' : 'stopped'), ['enabled' => $action === 'start']);
}

$frequency = input_int('frequency_minutes');
if ($frequency !== null && ($frequency < 5 || $frequency > 1440)) error_response('Frequency must be 5–1440 minutes.', 422);
$platforms = input('platforms');
if ($platforms !== null) {
    if (!is_array($platforms)) error_response('platforms must be an array.', 422);
    foreach ($platforms as $p) {
        if (!in_array($p, ['facebook', 'instagram', 'youtube'], true)) error_response('Unsupported monitoring platform: ' . $p, 422);
    }
}
$categoryIds = input('category_ids');
if ($categoryIds !== null) {
    if (!is_array($categoryIds)) error_response('category_ids must be an array.', 422);
    foreach ($categoryIds as $cid) {
        if (!ctype_digit((string) $cid)) error_response('category_ids must contain numeric ids.', 422);
    }
}
if ($frequency !== null) setting_set('monitoring_frequency_minutes', (string) $frequency);
if ($platforms !== null) setting_set('monitoring_platforms', json_encode(array_values($platforms)));
if ($categoryIds !== null) setting_set('monitoring_category_ids', json_encode(array_map('intval', $categoryIds)));
ActivityLog::log((int) $admin['id'], 'monitoring.config_update', 'monitoring_config', null, 'Monitoring configuration updated');
success_response('Monitoring configuration saved', [
    'frequency_minutes' => max(5, (int) setting_get('monitoring_frequency_minutes', '60')),
    'platforms' => setting_json('monitoring_platforms', []),
    'category_ids' => setting_json('monitoring_category_ids', []),
]);