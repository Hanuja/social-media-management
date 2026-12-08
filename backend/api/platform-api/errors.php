<?php
// GET /api/platform-api/errors — List API errors
// GET /api/platform-api/errors/{id} — Get error details

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH;
$pathParts = explode('/', trim($path, '/'));

// Extract error ID if present
$errorId = null;
if (count($pathParts) >= 5 && is_numeric($pathParts[4])) {
    $errorId = (int) $pathParts[4];
}

if ($method === 'GET') {
    if ($errorId) {
        // Get specific error details
        $sql = "SELECT ae.*, ac.platform, ac.account_name
                FROM api_errors ae
                LEFT JOIN api_connections ac ON ae.connection_id = ac.id
                WHERE ae.id = ?";
        $stmt = db()->prepare($sql);
        $stmt->execute([$errorId]);
        $error = $stmt->fetch();

        if (!$error) {
            error_response('Error not found', 404);
        }

        success_response('Error details retrieved', ['error' => $error]);
    } else {
        // List errors with filters
        $platform = sanitize_string(input('platform'), 40);
        $status = sanitize_string(input('status'), 40);
        $limit = input_int('limit', 50);

        $conditions = ['1=1'];
        $params = [];

        if ($platform) {
            $conditions[] = 'ac.platform = ?';
            $params[] = $platform;
        }

        if ($status) {
            $conditions[] = 'ae.resolution_status = ?';
            $params[] = $status;
        }

        $whereClause = implode(' AND ', $conditions);

        $sql = "SELECT ae.*, ac.platform, ac.account_name
                FROM api_errors ae
                LEFT JOIN api_connections ac ON ae.connection_id = ac.id
                WHERE $whereClause
                ORDER BY ae.occurrence_time DESC
                LIMIT ?";
        $params[] = $limit;

        $stmt = db()->prepare($sql);
        $stmt->execute($params);
        $errors = $stmt->fetchAll();

        success_response('Errors retrieved', [
            'errors' => $errors,
            'total' => count($errors)
        ]);
    }
}

error_response('Method not allowed', 405);
