<?php
// Key/value app settings helpers (app_settings table).

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

function setting_get(string $key, ?string $default = null): ?string
{
    $stmt = db()->prepare('SELECT value FROM app_settings WHERE key = ?');
    $stmt->execute([$key]);
    $value = $stmt->fetchColumn();
    return $value === false ? $default : (string) $value;
}

function setting_set(string $key, string $value): void
{
    db()->prepare('INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()')
        ->execute([$key, $value]);
}

function setting_json(string $key, array $default = []): array
{
    $raw = setting_get($key);
    if ($raw === null || $raw === '') return $default;
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : $default;
}