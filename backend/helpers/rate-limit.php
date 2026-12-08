<?php
// Minimal file-based rate limiter (per IP + action key).

declare(strict_types=1);

function rate_limit(string $key, int $maxAttempts, int $windowSeconds): bool
{
    $dir = __DIR__ . '/../storage/rate';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);

    $ip  = $_SERVER['REMOTE_ADDR'] ?? 'cli';
    $file = $dir . '/' . preg_replace('/[^a-zA-Z0-9._-]/', '_', "$key.$ip") . '.json';

    $now = time();
    $data = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
    $hits = is_array($data) ? array_values(array_filter($data, fn($t) => $t > $now - $windowSeconds)) : [];

    if (count($hits) >= $maxAttempts) return false;

    $hits[] = $now;
    file_put_contents($file, json_encode($hits), LOCK_EX);
    return true;
}
