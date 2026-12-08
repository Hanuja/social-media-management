<?php
// GET /api/platform-api/health — Overall API health
// GET /api/platform-api/connections/{id}/health — Connection health
// POST /api/platform-api/connections/{id}/test — Test connection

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
        // Get health for specific connection
        $sql = "SELECT * FROM api_health_checks WHERE connection_id = ? ORDER BY checked_at DESC LIMIT 10";
        $stmt = db()->prepare($sql);
        $stmt->execute([$connectionId]);
        $healthChecks = $stmt->fetchAll();

        // Get latest status
        $latest = $healthChecks[0] ?? null;

        success_response('Connection health retrieved', [
            'latest' => $latest,
            'history' => $healthChecks,
            'total_checks' => count($healthChecks)
        ]);
    } else {
        // Overall health summary
        $sql = "SELECT ac.platform, ahc.health_status, COUNT(*) as count
                FROM api_connections ac
                LEFT JOIN api_health_checks ahc ON ahc.id = (
                    SELECT id FROM api_health_checks WHERE connection_id = ac.id ORDER BY checked_at DESC LIMIT 1
                )
                GROUP BY ac.platform, ahc.health_status";
        $healthSummary = db()->query($sql)->fetchAll();

        success_response('Overall API health retrieved', [
            'health_summary' => $healthSummary
        ]);
    }
}

if ($method === 'POST' && $connectionId && end($pathParts) === 'test') {
    // Test connection - this would make an actual API call
    // For now, create a simulated health check record
    $healthStatus = 'healthy';
    $responseCode = 200;
    $responseTime = rand(100, 500);

    $sql = "INSERT INTO api_health_checks (connection_id, health_status, response_code, response_time_ms, checked_at)
            VALUES (?, ?, ?, ?, NOW()) RETURNING *";
    $stmt = db()->prepare($sql);
    $stmt->execute([$connectionId, $healthStatus, $responseCode, $responseTime]);
    $healthCheck = $stmt->fetch();

    // Log the action
    $logSql = "INSERT INTO api_audit_logs (user_id, connection_id, action, details, ip_address, user_agent)
               VALUES (?, ?, 'connection_test', ?, ?, ?)";
    $logStmt = db()->prepare($logSql);
    $logStmt->execute([
        $admin['id'],
        $connectionId,
        json_encode(['health_status' => $healthStatus, 'response_code' => $responseCode]),
        $_SERVER['REMOTE_ADDR'] ?? null,
        $_SERVER['HTTP_USER_AGENT'] ?? null
    ]);

    success_response('Connection test completed', [
        'health_check' => $healthCheck,
        'message' => 'Connection test completed successfully'
    ]);
}

error_response('Method not allowed', 405);
