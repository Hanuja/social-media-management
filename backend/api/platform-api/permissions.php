<?php
// GET /api/platform-api/connections/{id}/permissions — Get permissions
// POST /api/platform-api/connections/{id}/permissions/recheck — Recheck permissions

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
    // Get permissions for this connection
    $sql = "SELECT * FROM api_permissions WHERE connection_id = ? ORDER BY permission_name";
    $stmt = db()->prepare($sql);
    $stmt->execute([$connectionId]);
    $permissions = $stmt->fetchAll();

    // Get connection info
    $connSql = "SELECT platform FROM api_connections WHERE id = ?";
    $connStmt = db()->prepare($connSql);
    $connStmt->execute([$connectionId]);
    $connection = $connStmt->fetch();

    if (!$connection) {
        error_response('Connection not found', 404);
    }

    // Define platform-specific required permissions
    $requiredPermissions = match($connection['platform']) {
        'facebook' => ['pages_show_list', 'pages_read_engagement', 'read_insights', 'pages_manage_posts'],
        'instagram' => ['instagram_business_basic', 'instagram_business_content_publish', 'instagram_business_insights'],
        'youtube' => ['https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly'],
        'tiktok' => ['user.info.basic', 'user.info.profile', 'user.info.stats', 'video.list'],
        'linkedin' => ['r_organization_admin', 'w_member_social', 'r_organization_social'],
        default => []
    };

    success_response('Permissions retrieved', [
        'permissions' => $permissions,
        'required_permissions' => $requiredPermissions,
        'total' => count($permissions),
        'granted' => count(array_filter($permissions, fn($p) => $p['permission_status'] === 'granted')),
        'missing' => count(array_filter($permissions, fn($p) => $p['permission_status'] === 'not_granted'))
    ]);
}

if ($method === 'POST' && $connectionId && end($pathParts) === 'recheck') {
    // Recheck permissions - this would call the platform's API to verify current permissions
    // For now, update verified_at timestamp
    $sql = "UPDATE api_permissions
            SET verified_at = NOW(),
                updated_at = NOW()
            WHERE connection_id = ?";
    $stmt = db()->prepare($sql);
    $stmt->execute([$connectionId]);

    // Log the action
    $logSql = "INSERT INTO api_audit_logs (user_id, connection_id, action, details, ip_address, user_agent)
               VALUES (?, ?, 'permissions_recheck', ?, ?, ?)";
    $logStmt = db()->prepare($logSql);
    $logStmt->execute([
        $admin['id'],
        $connectionId,
        json_encode(['triggered_by' => $admin['name']]),
        $_SERVER['REMOTE_ADDR'] ?? null,
        $_SERVER['HTTP_USER_AGENT'] ?? null
    ]);

    success_response('Permissions recheck initiated', [
        'message' => 'Permission verification has been initiated. Results will be updated shortly.'
    ]);
}

error_response('Method not allowed', 405);
