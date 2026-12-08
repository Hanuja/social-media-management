<?php
// Consistent JSON response helpers.

declare(strict_types=1);

function json_response(int $status, string $message, mixed $data = null, array $errors = []): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    // Dynamic, authenticated API data must never be heuristically cached by the browser.
    header('Cache-Control: no-store');

    $payload = ['success' => $status < 400, 'message' => $message];
    if ($data !== null) $payload['data'] = $data;
    if ($errors) $payload['errors'] = $errors;

    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function success_response(string $message, mixed $data = null, int $status = 200): never
{
    json_response($status, $message, $data);
}

function error_response(string $message, int $status = 400, array $errors = []): never
{
    json_response($status, $message, null, $errors);
}
