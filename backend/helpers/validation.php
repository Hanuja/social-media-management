<?php
// Input validation & sanitization helpers.

declare(strict_types=1);

function input(string $key, mixed $default = null): mixed
{
    // JSON body takes precedence, then query string, then form data.
    static $json = null;
    if ($json === null) {
        $raw = file_get_contents('php://input');
        $json = $raw ? json_decode($raw, true) : [];
        if (!is_array($json)) $json = [];
    }
    return $json[$key] ?? $_GET[$key] ?? $_POST[$key] ?? $default;
}

function input_int(string $key, ?int $default = null): ?int
{
    $v = input($key);
    if ($v === null || $v === '') return $default;
    return filter_var($v, FILTER_VALIDATE_INT) !== false ? (int) $v : $default;
}

function require_fields(array $fields): void
{
    $missing = [];
    foreach ($fields as $f) {
        $v = input($f);
        if ($v === null || (is_string($v) && trim($v) === '')) $missing[] = $f;
    }
    if ($missing) {
        error_response('Validation failed', 422, ['missing' => $missing]);
    }
}

function sanitize_string(?string $v, int $max = 5000): ?string
{
    if ($v === null) return null;
    $v = trim($v);
    if ($max > 0 && mb_strlen($v) > $max) $v = mb_substr($v, 0, $max);
    return $v;
}

function is_valid_email(string $v): bool
{
    return filter_var($v, FILTER_VALIDATE_EMAIL) !== false;
}

function pagination_params(): array
{
    $page  = max(1, input_int('page', 1));
    $limit = min(100, max(1, input_int('limit', 20)));
    return [$page, $limit, ($page - 1) * $limit];
}
