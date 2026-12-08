<?php
// Core PHP REST API front controller.
// Routes /api/<group>/<action> to api/<group>/<action>.php

declare(strict_types=1);

date_default_timezone_set('Asia/Colombo');

$root = __DIR__;

// Load environment variables from .env
$envFile = $root . '/.env';
if (is_file($envFile)) {
    foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) continue;
        [$k, $v] = explode('=', $line, 2);
        $k = trim($k); $v = trim($v);
        if (!array_key_exists($k, $_ENV)) {
            $_ENV[$k] = $v;
            putenv("$k=$v");
        }
    }
}

// CORS must run before anything else (handles preflight).
require_once $root . '/config/cors.php';
require_once $root . '/helpers/response.php';
require_once $root . '/helpers/validation.php';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Resolve route: find the "api" segment in the request URI.
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? '';
$segments = array_values(array_filter(explode('/', $uri), static fn(string $segment): bool => $segment !== ''));

$apiIndex = array_search('api', $segments, true);
if ($apiIndex === false || !isset($segments[$apiIndex + 1])) {
    json_response(404, 'Not found', null, ['message' => 'Unknown route']);
}

$route = array_slice($segments, $apiIndex + 1);
if ($route === ['facebook', 'health']) {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        header('Allow: GET, OPTIONS');
        error_response('Method not allowed', 405);
    }
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo 'Facebook Backend API is working!';
    exit;
}
if ($route === ['facebook', 'callback.php']) {
    $oauthPlatform = 'facebook';
    $route = ['social-accounts', 'oauth-return'];
}
if ($route[0] === 'social') {
    $tail = array_slice($route, 1);
    $resource = $tail[1] ?? '';
    if (count($tail) === 2 && in_array($tail[0], ['connect', 'callback'], true) && preg_match('/^[a-z]+$/D', $resource)) {
        $oauthPlatform = $resource;
        $route = ['social-accounts', $tail[0] === 'callback' ? 'oauth-return' : 'connect'];
    } elseif (($tail[0] ?? '') === 'accounts') {
        $route = match (true) {
            count($tail) === 1 => ['social-accounts'],
            count($tail) === 2 && $resource === 'sync-all' => ['social-accounts', 'sync-all'],
            count($tail) === 2 && ctype_digit($resource) => ['social-accounts', $resource],
            count($tail) === 3 && ctype_digit($resource) && in_array($tail[2], ['sync-logs', 'sync'], true)
                => ['social-accounts', $resource, $tail[2] === 'sync-logs' ? 'logs' : 'sync'],
            default => [],
        };
    } else {
        $route = [];
    }
    if (!$route) error_response('Unknown social route.', 404);
}

$group  = preg_replace('/[^a-z0-9_-]/i', '', $route[0]);
$seg2   = $route[1] ?? null;
$seg3   = $route[2] ?? null;

// Support REST resource ID patterns such as /api/social-accounts/{id} or /api/social-accounts/{id}/sync
if ($seg2 !== null && ctype_digit($seg2)) {
    $_GET['id'] = $seg2;
    $action = $seg3 !== null
        ? preg_replace('/[^a-z0-9_-]/i', '', preg_replace('/\.php$/', '', $seg3))
        : 'item';
} else {
    $action = $seg2 !== null
        ? preg_replace('/[^a-z0-9_-]/i', '', preg_replace('/\.php$/', '', $seg2))
        : 'index';
}

// Health check shortcut
if ($group === 'health') {
    json_response(200, 'OK', ['status' => 'up', 'time' => date('c')]);
}

$file = $root . '/api/' . $group . '/' . $action . '.php';
if (!is_file($file)) {
    json_response(404, 'Not found', null, ['message' => "No endpoint for /api/$group/$action"]);
}

try {
    require_once $file;
} catch (\Throwable $e) {
    error_log(sprintf('[%s] %s in %s:%d', get_class($e), $e->getMessage(), $e->getFile(), $e->getLine()));
    $isDev = getenv('APP_ENV') === 'development';
    json_response(500, $isDev ? $e->getMessage() : 'Internal server error', null, [
        'message' => $isDev ? sprintf('%s (%s:%d)', $e->getMessage(), basename($e->getFile()), $e->getLine()) : 'Internal server error',
    ]);
}
