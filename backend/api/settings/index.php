<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$defaults = [
    'app_name' => 'Political Social Media Management',
    'timezone' => 'UTC',
    'date_format' => 'Y-m-d H:i',
    'monitoring_frequency_minutes' => '30',
    'notify_new_posts' => 'true',
    'notify_sentiment_alerts' => 'true',
    'notify_approvals' => 'true',
    'notify_api_errors' => 'true',
];

$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'GET') {
    auth_required();
    $stored = db()->query('SELECT key, value FROM app_settings')->fetchAll(PDO::FETCH_KEY_PAIR);
    success_response('Settings retrieved', array_replace($defaults, array_intersect_key($stored, $defaults)));
}
if (!in_array($method, ['PATCH', 'POST'], true)) {
    header('Allow: GET, PATCH, POST');
    error_response('Method not allowed', 405);
}
$admin = require_role(['super_admin', 'admin']);
$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body) || !$body || array_diff_key($body, $defaults)) error_response('Provide supported settings.', 422);

$updates = [];
foreach ($body as $key => $value) {
    $valid = match ($key) {
        'app_name' => is_string($value) && mb_check_encoding($value, 'UTF-8')
            && trim($value) !== '' && mb_strlen(trim($value)) <= 120 && !preg_match('/[\x00-\x1f\x7f]/', $value),
        'timezone' => is_string($value) && in_array($value, DateTimeZone::listIdentifiers(), true),
        'date_format' => in_array($value, ['Y-m-d H:i', 'd/m/Y H:i', 'M j, Y g:i A', 'Y-m-d'], true),
        'monitoring_frequency_minutes' => (is_int($value) || is_string($value))
            && filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 5, 'max_range' => 1440]]) !== false,
        default => in_array($value, [true, false, 'true', 'false'], true),
    };
    if (!$valid) error_response('Invalid settings.', 422, [$key => 'Choose a supported value.']);
    $updates[$key] = is_bool($value) ? ($value ? 'true' : 'false') : trim((string) $value);
}

$pdo = db();
$pdo->beginTransaction();
try {
    $stmt = $pdo->prepare('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()');
    ksort($updates);
    foreach ($updates as $key => $value) $stmt->execute([$key, $value]);
    ActivityLog::log((int) $admin['id'], 'settings.update', 'settings', null, 'Updated ' . count($updates) . ' setting(s)');
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
}
success_response('Settings updated');
