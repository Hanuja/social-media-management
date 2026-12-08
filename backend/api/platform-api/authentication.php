<?php
// GET /api/platform-api/connections/{id}/authentication — Get authentication status
// POST /api/platform-api/connections/{id}/refresh — Refresh access token

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$pathParts = explode('/', trim($path, '/'));

// Extract connection ID
$connectionId = null;
if (count($pathParts) >= 5 && is_numeric($pathParts[4])) {
    $connectionId = (int) $pathParts[4];
}

if ($method === 'GET' && $connectionId) {
    // Get authentication status
    $sql = "SELECT ac.authentication_status, ac.connection_status, ac.last_verified_at,
            adc.credential_type, adc.credential_status, adc.token_expires_at, adc.last_refreshed_at, adc.refresh_supported
            FROM api_connections ac
            LEFT JOIN api_credentials adc ON adc.connection_id = ac.id
            WHERE ac.id = ?";
    $stmt = db()->prepare($sql);
    $stmt->execute([$connectionId]);
    $auth = $stmt->fetch();

    if (!$auth) {
        error_response('Connection not found', 404);
    }

    // Calculate token expiry status
    $expiryStatus = 'valid';
    if ($auth['token_expires_at']) {
        $expiryTime = new DateTime($auth['token_expires_at']);
        $now = new DateTime();
        $diff = $now->diff($expiryTime);

        if ($expiryTime < $now) {
            $expiryStatus = 'expired';
        } elseif ($diff->days <= 7) {
            $expiryStatus = 'expiring_soon';
        }
    }

    success_response('Authentication status retrieved', [
        'authentication_status' => $auth['authentication_status'],
        'connection_status' => $auth['connection_status'],
        'credential_status' => $auth['credential_status'],
        'token_expiry_status' => $expiryStatus,
        'token_expires_at' => $auth['token_expires_at'],
        'last_refreshed_at' => $auth['last_refreshed_at'],
        'refresh_supported' => (bool) $auth['refresh_supported'],
        'last_verified_at' => $auth['last_verified_at']
    ]);
}

if ($method === 'POST' && $connectionId && end($pathParts) === 'refresh') {
    // Refresh access token
    // This would call the platform's token refresh endpoint
    // For now, update the last_refreshed_at timestamp to simulate the action
    $sql = "UPDATE api_credentials
            SET last_refreshed_at = NOW(),
                updated_at = NOW()
            WHERE connection_id = ? RETURNING *";
    $stmt = db()->prepare($sql);
    $stmt->execute([$connectionId]);
    $updated = $stmt->fetch();

    if (!$updated) {
        error_response('Credentials not found', 404);
    }

    // Log the action
    $logSql = "INSERT INTO api_audit_logs (user_id, connection_id, action, details, ip_address, user_agent)
               VALUES (?, ?, 'token_refresh', ?, ?, ?)";
    $logStmt = db()->prepare($logSql);
    $logStmt->execute([
        $admin['id'],
        $connectionId,
        json_encode(['credential_type' => $updated['credential_type']]),
        $_SERVER['REMOTE_ADDR'] ?? null,
        $_SERVER['HTTP_USER_AGENT'] ?? null
    ]);

    success_response('Token refreshed', ['credential' => [
        'credential_type' => $updated['credential_type'],
        'credential_status' => $updated['credential_status'],
        'last_refreshed_at' => $updated['last_refreshed_at']
    ]]);
}

error_response('Method not allowed', 405);
