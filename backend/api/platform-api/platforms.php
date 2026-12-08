<?php
// GET /api/platform-api/platforms — List supported platforms

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    // Get all platforms from social_platforms table
    $sql = "SELECT * FROM social_platforms ORDER BY name";
    $platforms = db()->query($sql)->fetchAll();

    // Add connection stats for each platform
    foreach ($platforms as &$platform) {
        $slug = $platform['slug'];

        // Count connections
        $stmt = db()->prepare("SELECT COUNT(*) FROM api_connections WHERE platform = ?");
        $stmt->execute([$slug]);
        $platform['total_connections'] = (int) $stmt->fetchColumn();

        // Count active connections
        $stmt = db()->prepare("SELECT COUNT(*) FROM api_connections WHERE platform = ? AND connection_status = 'connected'");
        $stmt->execute([$slug]);
        $platform['active_connections'] = (int) $stmt->fetchColumn();

        // Count permission issues
        $stmt = db()->prepare("SELECT COUNT(*) FROM api_permissions ap
                               JOIN api_connections ac ON ap.connection_id = ac.id
                               WHERE ac.platform = ? AND ap.permission_status IN ('not_granted', 'expired', 'revoked')");
        $stmt->execute([$slug]);
        $platform['permission_issues'] = (int) $stmt->fetchColumn();

        // Get latest health status
        $stmt = db()->prepare("SELECT health_status, checked_at FROM api_health_checks ahc
                               JOIN api_connections ac ON ahc.connection_id = ac.id
                               WHERE ac.platform = ?
                               ORDER BY ahc.checked_at DESC LIMIT 1");
        $stmt->execute([$slug]);
        $health = $stmt->fetch();
        $platform['latest_health_status'] = $health['health_status'] ?? 'not_tested';
        $platform['last_health_check'] = $health['checked_at'] ?? null;
    }

    success_response('Platforms retrieved', [
        'platforms' => $platforms,
        'total' => count($platforms)
    ]);
}

error_response('Method not allowed', 405);
