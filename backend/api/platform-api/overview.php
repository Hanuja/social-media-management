<?php
// GET /api/platform-api/overview — Platform API Settings Overview KPIs

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    // Calculate KPIs from actual database records

    // Total Platforms
    $totalPlatforms = db()->query("SELECT COUNT(*) FROM social_platforms")->fetchColumn();

    // Connected Platforms (with active connections)
    $connectedPlatforms = db()->query("SELECT COUNT(DISTINCT platform) FROM api_connections WHERE connection_status = 'connected'")->fetchColumn();

    // Active API Connections
    $activeConnections = db()->query("SELECT COUNT(*) FROM api_connections WHERE connection_status = 'connected' AND authentication_status = 'authenticated'")->fetchColumn();

    // Permission Issues (missing or expired permissions)
    $permissionIssues = db()->query("SELECT COUNT(*) FROM api_permissions WHERE permission_status IN ('not_granted', 'expired', 'revoked')")->fetchColumn();

    // Expiring Credentials (tokens expiring within 7 days)
    $expiringCredentials = db()->query("SELECT COUNT(*) FROM api_credentials WHERE credential_status = 'valid' AND token_expires_at BETWEEN NOW() AND NOW() + INTERVAL '7 days'")->fetchColumn();

    // Failed Synchronizations in last 24 hours
    $failedSyncs = db()->query("SELECT COUNT(*) FROM api_sync_jobs WHERE job_status = 'failed' AND created_at >= NOW() - INTERVAL '24 hours'")->fetchColumn();

    $kpis = [
        'total_platforms' => (int) $totalPlatforms,
        'connected_platforms' => (int) $connectedPlatforms,
        'active_connections' => (int) $activeConnections,
        'permission_issues' => (int) $permissionIssues,
        'expiring_credentials' => (int) $expiringCredentials,
        'failed_synchronizations' => (int) $failedSyncs
    ];

    success_response('Platform API overview retrieved', [
        'kpis' => $kpis,
        'last_updated' => (new DateTime())->format('Y-m-d H:i:s')
    ]);
}

error_response('Method not allowed', 405);
