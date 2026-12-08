<?php
// GET /api/platform-api/sync — Sync overview
// POST /api/platform-api/connections/{id}/sync — Trigger sync
// POST /api/platform-api/sync/{jobId}/retry — Retry failed sync
// GET /api/platform-api/sync/history — Sync history

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$pathParts = explode('/', trim($path, '/'));

// Extract connection ID or job ID
$connectionId = null;
$jobId = null;
if (count($pathParts) >= 5) {
    if (is_numeric($pathParts[4]) && $pathParts[5] === 'sync') {
        $connectionId = (int) $pathParts[4];
    } elseif ($pathParts[3] === 'sync' && is_numeric($pathParts[4])) {
        $jobId = (int) $pathParts[4];
    }
}

if ($method === 'GET') {
    if (end($pathParts) === 'history') {
        // Get sync history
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
            $conditions[] = 'asj.job_status = ?';
            $params[] = $status;
        }

        $whereClause = implode(' AND ', $conditions);

        $sql = "SELECT asj.*, ac.platform, ac.account_name
                FROM api_sync_jobs asj
                JOIN api_connections ac ON asj.connection_id = ac.id
                WHERE $whereClause
                ORDER BY asj.created_at DESC
                LIMIT ?";
        $params[] = $limit;

        $stmt = db()->prepare($sql);
        $stmt->execute($params);
        $syncJobs = $stmt->fetchAll();

        success_response('Sync history retrieved', [
            'sync_jobs' => $syncJobs,
            'total' => count($syncJobs)
        ]);
    } else {
        // Sync overview
        $sql = "SELECT ac.platform, asj.data_category,
                COUNT(*) as total_jobs,
                COUNT(CASE WHEN asj.job_status = 'completed' THEN 1 END) as completed,
                COUNT(CASE WHEN asj.job_status = 'failed' THEN 1 END) as failed,
                COUNT(CASE WHEN asj.job_status = 'in_progress' THEN 1 END) as in_progress
                FROM api_sync_jobs asj
                JOIN api_connections ac ON asj.connection_id = ac.id
                GROUP BY ac.platform, asj.data_category";
        $syncOverview = db()->query($sql)->fetchAll();

        success_response('Sync overview retrieved', [
            'sync_overview' => $syncOverview
        ]);
    }
}

if ($method === 'POST') {
    if ($connectionId && end($pathParts) === 'sync') {
        // Trigger sync for connection
        $dataCategory = sanitize_string(input('data_category'), 40) ?: 'all';

        $sql = "INSERT INTO api_sync_jobs (connection_id, data_category, job_status, started_at, created_at)
                VALUES (?, ?, 'in_progress', NOW(), NOW()) RETURNING *";
        $stmt = db()->prepare($sql);
        $stmt->execute([$connectionId, $dataCategory]);
        $job = $stmt->fetch();

        // Log the action
        $logSql = "INSERT INTO api_audit_logs (user_id, connection_id, action, details, ip_address, user_agent)
                   VALUES (?, ?, 'sync_started', ?, ?, ?)";
        $logStmt = db()->prepare($logSql);
        $logStmt->execute([
            $admin['id'],
            $connectionId,
            json_encode(['data_category' => $dataCategory]),
            $_SERVER['REMOTE_ADDR'] ?? null,
            $_SERVER['HTTP_USER_AGENT'] ?? null
        ]);

        success_response('Sync started', ['job' => $job]);
    }

    if ($jobId && end($pathParts) === 'retry') {
        // Retry failed sync
        $sql = "UPDATE api_sync_jobs
                SET job_status = 'pending',
                    retry_count = retry_count + 1,
                    updated_at = NOW()
                WHERE id = ? AND job_status = 'failed'
                RETURNING *";
        $stmt = db()->prepare($sql);
        $stmt->execute([$jobId]);
        $job = $stmt->fetch();

        if (!$job) {
            error_response('Job not found or not in failed state', 404);
        }

        success_response('Sync job queued for retry', ['job' => $job]);
    }
}

error_response('Method not allowed', 405);
