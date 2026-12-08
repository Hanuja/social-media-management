<?php
// GET /api/platform-api/connections — List all API connections
// GET /api/platform-api/connections/{id} — Get connection details
// POST /api/platform-api/connections/{id}/disconnect — Disconnect account
// POST /api/platform-api/connections/{id}/reconnect — Reconnect account

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$pathParts = explode('/', trim($path, '/'));

// Extract connection ID if present
$connectionId = null;
if (count($pathParts) >= 5 && is_numeric($pathParts[4])) {
    $connectionId = (int) $pathParts[4];
}

if ($method === 'GET') {
    if ($connectionId) {
        // Get specific connection details
        $sql = "SELECT ac.*, sa.account_name as social_account_name, sa.handle, sa.followers_count,
                a.name as connected_by_name
                FROM api_connections ac
                LEFT JOIN social_accounts sa ON ac.social_account_id = sa.id
                LEFT JOIN admins a ON ac.connected_by = a.id
                WHERE ac.id = ?";
        $stmt = db()->prepare($sql);
        $stmt->execute([$connectionId]);
        $connection = $stmt->fetch();

        if (!$connection) {
            error_response('Connection not found', 404);
        }

        // Get permissions for this connection
        $permSql = "SELECT * FROM api_permissions WHERE connection_id = ?";
        $permStmt = db()->prepare($permSql);
        $permStmt->execute([$connectionId]);
        $permissions = $permStmt->fetchAll();

        // Get capabilities for this connection
        $capSql = "SELECT * FROM api_capabilities WHERE connection_id = ?";
        $capStmt = db()->prepare($capSql);
        $capStmt->execute([$connectionId]);
        $capabilities = $capStmt->fetchAll();

        // Get latest health check
        $healthSql = "SELECT * FROM api_health_checks WHERE connection_id = ? ORDER BY checked_at DESC LIMIT 1";
        $healthStmt = db()->prepare($healthSql);
        $healthStmt->execute([$connectionId]);
        $health = $healthStmt->fetch();

        // Get credential status
        $credSql = "SELECT credential_type, credential_status, token_expires_at, last_refreshed_at, refresh_supported
                    FROM api_credentials WHERE connection_id = ?";
        $credStmt = db()->prepare($credSql);
        $credStmt->execute([$connectionId]);
        $credentials = $credStmt->fetchAll();

        success_response('Connection details retrieved', [
            'connection' => $connection,
            'permissions' => $permissions,
            'capabilities' => $capabilities,
            'health' => $health,
            'credentials' => $credentials
        ]);
    } else {
        // List all connections
        $platform = sanitize_string(input('platform'), 40);
        $status = sanitize_string(input('status'), 40);

        $conditions = ['1=1'];
        $params = [];

        if ($platform) {
            $conditions[] = 'ac.platform = ?';
            $params[] = $platform;
        }

        if ($status) {
            $conditions[] = 'ac.connection_status = ?';
            $params[] = $status;
        }

        $whereClause = implode(' AND ', $conditions);

        $sql = "SELECT ac.*, sa.account_name as social_account_name, sa.handle, sa.followers_count,
                (SELECT COUNT(*) FROM api_permissions ap WHERE ap.connection_id = ac.id AND ap.permission_status = 'granted') as granted_permissions,
                (SELECT COUNT(*) FROM api_permissions ap WHERE ap.connection_id = ac.id AND ap.permission_status = 'not_granted') as missing_permissions,
                (SELECT health_status FROM api_health_checks ahc WHERE ahc.connection_id = ac.id ORDER BY ahc.checked_at DESC LIMIT 1) as current_health_status
                FROM api_connections ac
                LEFT JOIN social_accounts sa ON ac.social_account_id = sa.id
                WHERE $whereClause
                ORDER BY ac.created_at DESC";

        $stmt = db()->prepare($sql);
        $stmt->execute($params);
        $connections = $stmt->fetchAll();

        success_response('Connections retrieved', [
            'connections' => $connections,
            'total' => count($connections)
        ]);
    }
}

if ($method === 'POST' && $connectionId) {
    $action = end($pathParts);

    if ($action === 'disconnect') {
        // Disconnect account
        $sql = "UPDATE api_connections
                SET connection_status = 'disconnected',
                    authentication_status = 'not_authenticated',
                    updated_at = NOW()
                WHERE id = ? RETURNING *";
        $stmt = db()->prepare($sql);
        $stmt->execute([$connectionId]);
        $updated = $stmt->fetch();

        if (!$updated) {
            error_response('Connection not found', 404);
        }

        // Log the action
        $logSql = "INSERT INTO api_audit_logs (user_id, connection_id, action, details, ip_address, user_agent)
                   VALUES (?, ?, 'disconnect', ?, ?, ?)";
        $logStmt = db()->prepare($logSql);
        $logStmt->execute([
            $admin['id'],
            $connectionId,
            json_encode(['platform' => $updated['platform'], 'account' => $updated['account_name']]),
            $_SERVER['REMOTE_ADDR'] ?? null,
            $_SERVER['HTTP_USER_AGENT'] ?? null
        ]);

        success_response('Account disconnected', ['connection' => $updated]);
    }

    if ($action === 'reconnect') {
        // Reconnect - this would trigger the OAuth flow again
        // For now, return the connection info to initiate reconnection
        $sql = "SELECT * FROM api_connections WHERE id = ?";
        $stmt = db()->prepare($sql);
        $stmt->execute([$connectionId]);
        $connection = $stmt->fetch();

        if (!$connection) {
            error_response('Connection not found', 404);
        }

        // In a real implementation, this would use the existing SocialAccountConnection service
        // to initiate a new OAuth flow for reconnection
        success_response('Reconnection initiated', [
            'connection' => $connection,
            'message' => 'Please use the social accounts connect flow to reauthorize this account'
        ]);
    }
}

error_response('Method not allowed', 405);
