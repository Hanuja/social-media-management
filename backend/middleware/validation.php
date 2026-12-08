<?php
// Request validation middleware — thin wrapper around helpers/validation.php.

declare(strict_types=1);

require_once __DIR__ . '/../helpers/validation.php';

function validate_required(array $fields): void
{
    require_fields($fields);
}

function validate_enum(string $key, array $allowed, ?string $default = null): string
{
    $v = input($key, $default);
    if ($v === null) error_response('Validation failed', 422, ["$key" => 'is required']);
    if (!in_array($v, $allowed, true)) {
        error_response('Validation failed', 422, ["$key" => 'must be one of: ' . implode(', ', $allowed)]);
    }
    return $v;
}

function validate_date(string $key): ?string
{
    $v = input($key);
    if ($v === null || $v === '') return null;
    $d = DateTime::createFromFormat('Y-m-d', (string) $v);
    if (!$d || $d->format('Y-m-d') !== $v) {
        error_response('Validation failed', 422, ["$key" => 'must be YYYY-MM-DD']);
    }
    return $v;
}
