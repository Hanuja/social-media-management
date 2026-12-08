<?php
// Simple file-based audit/activity logging.

declare(strict_types=1);

function app_log(string $level, string $message, array $context = []): void
{
    $dir = __DIR__ . '/../storage/logs';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    $line = sprintf(
        "[%s] %s: %s %s\n",
        date('c'), strtoupper($level), $message,
        $context ? json_encode($context, JSON_UNESCAPED_SLASHES) : ''
    );
    @file_put_contents($dir . '/' . date('Y-m-d') . '.log', $line, FILE_APPEND | LOCK_EX);
}
