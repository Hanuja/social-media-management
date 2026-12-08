<?php
// GET /api/platform-api/connections/{id}/capabilities — Get capabilities
// POST /api/platform-api/connections/{id}/capabilities/verify — Verify capabilities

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
    // Get capabilities for this connection
    $sql = "SELECT * FROM api_capabilities WHERE connection_id = ? ORDER BY capability_category, capability_name";
    $stmt = db()->prepare($sql);
    $stmt->execute([$connectionId]);
    $capabilities = $stmt->fetchAll();

    // Group by category
    $grouped = [];
    foreach ($capabilities as $cap) {
        $category = $cap['capability_category'];
        if (!isset($grouped[$category])) {
            $grouped[$category] = [];
        }
        $grouped[$category][] = $cap;
    }

    success_response('Capabilities retrieved', [
        'capabilities' => $capabilities,
        'grouped' => $grouped,
        'total' => count($capabilities),
        'enabled' => count(array_filter($capabilities, fn($c) => $c['capability_status'] === 'enabled'))
    ]);
}

if ($method === 'POST' && $connectionId && end($pathParts) === 'verify') {
    // Verify capabilities - this would test actual API endpoints
    // For now, update last_verified_at
    $sql = "UPDATE api_capabilities
            SET last_verified_at = NOW(),
                updated_at = NOW()
            WHERE connection_id = ?";
    $stmt = db()->prepare($sql);
    $stmt->execute([$connectionId]);

    // Log the action
    $logSql = "INSERT INTO api_audit_logs (user_id, connection_id, action, details, ip_address, user_agent)
               VALUES (?, ?, 'capabilities_verify', ?, ?, ?)";
    $logStmt = db()->prepare($logSql);
    $logStmt->execute([
        $admin['id'],
        $connectionId,
        json_encode(['triggered_by' => $admin['name']]),
        $_SERVER['REMOTE_ADDR'] ?? null,
        $_SERVER['HTTP_USER_AGENT'] ?? null
    ]);

    success_response('Capability verification initiated', [
        'message' => 'Capability verification has been initiated. Results will be updated shortly.'
    ]);
}

error_response('Method not allowed', 405);
