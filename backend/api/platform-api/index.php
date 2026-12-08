<?php
// Platform API Settings API Router

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/response.php';

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$path = str_replace('/api/platform-api', '', $path);

// Route to appropriate endpoint
switch (true) {
    case $path === '' || $path === '/':
        require_once __DIR__ . '/overview.php';
        break;

    case preg_match('#^/overview$#', $path):
        require_once __DIR__ . '/overview.php';
        break;

    case preg_match('#^/platforms$#', $path):
        require_once __DIR__ . '/platforms.php';
        break;

    case preg_match('#^/connections$#', $path):
        require_once __DIR__ . '/connections.php';
        break;

    case preg_match('#^/connections/\d+$#', $path):
        require_once __DIR__ . '/connections.php';
        break;

    case preg_match('#^/connections/\d+/disconnect$#', $path):
        require_once __DIR__ . '/connections.php';
        break;

    case preg_match('#^/connections/\d+/reconnect$#', $path):
        require_once __DIR__ . '/connections.php';
        break;

    case preg_match('#^/connections/\d+/authentication$#', $path):
        require_once __DIR__ . '/authentication.php';
        break;

    case preg_match('#^/connections/\d+/refresh$#', $path):
        require_once __DIR__ . '/authentication.php';
        break;

    case preg_match('#^/connections/\d+/permissions$#', $path):
        require_once __DIR__ . '/permissions.php';
        break;

    case preg_match('#^/connections/\d+/permissions/recheck$#', $path):
        require_once __DIR__ . '/permissions.php';
        break;

    case preg_match('#^/connections/\d+/capabilities$#', $path):
        require_once __DIR__ . '/capabilities.php';
        break;

    case preg_match('#^/connections/\d+/capabilities/verify$#', $path):
        require_once __DIR__ . '/capabilities.php';
        break;

    case preg_match('#^/health$#', $path):
        require_once __DIR__ . '/health.php';
        break;

    case preg_match('#^/connections/\d+/health$#', $path):
        require_once __DIR__ . '/health.php';
        break;

    case preg_match('#^/connections/\d+/test$#', $path):
        require_once __DIR__ . '/health.php';
        break;

    case preg_match('#^/sync$#', $path):
        require_once __DIR__ . '/sync.php';
        break;

    case preg_match('#^/connections/\d+/sync$#', $path):
        require_once __DIR__ . '/sync.php';
        break;

    case preg_match('#^/sync/\d+/retry$#', $path):
        require_once __DIR__ . '/sync.php';
        break;

    case preg_match('#^/sync/history$#', $path):
        require_once __DIR__ . '/sync.php';
        break;

    case preg_match('#^/errors$#', $path):
        require_once __DIR__ . '/errors.php';
        break;

    case preg_match('#^/errors/\d+$#', $path):
        require_once __DIR__ . '/errors.php';
        break;

    case preg_match('#^/audit-logs$#', $path):
        require_once __DIR__ . '/audit.php';
        break;

    case preg_match('#^/notifications$#', $path):
        require_once __DIR__ . '/notifications.php';
        break;

    case preg_match('#^/notifications/\d+/read$#', $path):
        require_once __DIR__ . '/notifications.php';
        break;

    default:
        error_response('Endpoint not found', 404);
}
