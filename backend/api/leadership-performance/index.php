<?php
// Leadership Performance Analytics API Router

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/response.php';

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$path = str_replace('/api/leadership-performance', '', $path);

// Route to appropriate endpoint
switch (true) {
    case $path === '' || $path === '/':
        require_once __DIR__ . '/overview.php';
        break;

    case preg_match('#^/overview$#', $path):
        require_once __DIR__ . '/overview.php';
        break;

    case preg_match('#^/leaders$#', $path):
        require_once __DIR__ . '/leaders.php';
        break;

    case preg_match('#^/leaders/\d+$#', $path):
        require_once __DIR__ . '/leaders.php';
        break;

    case preg_match('#^/leaders/\d+/engagement$#', $path):
        require_once __DIR__ . '/engagement.php';
        break;

    case preg_match('#^/leaders/\d+/mentions$#', $path):
        require_once __DIR__ . '/mentions.php';
        break;

    case preg_match('#^/leaders/\d+/sentiment$#', $path):
        require_once __DIR__ . '/sentiment.php';
        break;

    case preg_match('#^/provinces$#', $path):
        require_once __DIR__ . '/provinces.php';
        break;

    case preg_match('#^/provinces/\d+$#', $path):
        require_once __DIR__ . '/provinces.php';
        break;

    case preg_match('#^/districts$#', $path):
        require_once __DIR__ . '/districts.php';
        break;

    case preg_match('#^/districts/\d+$#', $path):
        require_once __DIR__ . '/districts.php';
        break;

    case preg_match('#^/compare$#', $path):
        require_once __DIR__ . '/comparison.php';
        break;

    case preg_match('#^/reports$#', $path):
        require_once __DIR__ . '/reports.php';
        break;

    case preg_match('#^/reports/generate$#', $path):
        require_once __DIR__ . '/reports.php';
        break;

    case preg_match('#^/reports/\d+$#', $path):
        require_once __DIR__ . '/reports.php';
        break;

    case preg_match('#^/sentiment/\d+/review$#', $path):
        require_once __DIR__ . '/sentiment.php';
        break;

    default:
        error_response('Endpoint not found', 404);
}
