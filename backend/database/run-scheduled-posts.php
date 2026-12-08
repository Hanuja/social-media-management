<?php
// Single pass. Configure RUN_SCHEDULED_POSTS=1 in the CLI task's process environment to enable dispatch.

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// Deliberately check before loading .env: only the operator's CLI environment may activate the runner.
if (getenv('RUN_SCHEDULED_POSTS') !== '1') {
    fwrite(STDOUT, "Automatic publishing runner is disabled.\n");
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
require_once $root . '/services/PostScheduleWorker.php';

// The shared db() helper exits through json_response on connection failures; keep a nonzero CLI exit code.
register_shutdown_function(static function (): void {
    if ((int) http_response_code() >= 400) exit(1);
});

try {
    $summary = PostScheduleWorker::run();
    fwrite(STDOUT, $summary ? json_encode($summary, JSON_THROW_ON_ERROR) . "\n" : "No schedules due.\n");
} catch (Throwable $error) {
    error_log('Scheduled publishing runner failed: ' . get_class($error) . ': ' . $error->getMessage());
    exit(1);
}
