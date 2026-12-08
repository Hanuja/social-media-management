<?php
// Single detection pass. Configure RUN_DETECTION=1 in the CLI task's process environment to enable.

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Deliberately check before loading .env: only the operator's CLI environment may activate the runner.
if (getenv('RUN_DETECTION') !== '1') {
    fwrite(STDOUT, "Automatic detection runner is disabled.\n");
    exit;
}

$root = dirname(__DIR__);
$envFile = $root . '/.env';
if (is_file($envFile)) {
    foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) continue;
        [$key, $value] = array_map('trim', explode('=', $line, 2));
        if (getenv($key) === false) putenv("$key=$value");
    }
}

require_once $root . '/helpers/response.php';
require_once $root . '/services/DetectionService.php';

// The shared db() helper exits through json_response on connection failures; keep a nonzero CLI exit code.
register_shutdown_function(static function (): void {
    if ((int) http_response_code() >= 400) exit(1);
});

try {
    // Honour the configured monitoring frequency even if the OS scheduler fires more often.
    $frequency = max(5, (int) setting_get('monitoring_frequency_minutes', '60'));
    $lastRun = setting_get('monitoring_last_run_at');
    if ($lastRun && ($ts = strtotime($lastRun)) !== false && time() - $ts < $frequency * 60) {
        fwrite(STDOUT, json_encode(['skipped' => 'Frequency window not elapsed', 'next_run_at' => gmdate('c', $ts + $frequency * 60)]) . "\n");
        exit;
    }
    setting_set('monitoring_last_run_at', gmdate('c'));
    $summary = DetectionService::run(null, 120.0, true);
    fwrite(STDOUT, json_encode($summary, JSON_THROW_ON_ERROR) . "\n");
} catch (Throwable $error) {
    error_log('Detection runner failed: ' . get_class($error) . ': ' . $error->getMessage());
    exit(1);
}