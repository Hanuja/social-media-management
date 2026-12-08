<?php
// GET /api/platform-api/audit-logs — List audit logs

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../helpers/validation.php';
require_once __DIR__ . '/../../config/database.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $action = sanitize_string(input('action'), 100);
    $platform = sanitize_string(input('platform'), 40);
    $limit = input_int('limit', 50);

    $conditions = ['1=1'];
    $params = [];

    if ($action) {
        $conditions[] = 'aal.action = ?';
        $params[] = $action;
    }

    if ($platform) {
        $conditions[] = 'ac.platform = ?';
        $params[] = $platform;
    }

    $whereClause = implode(' AND ', $conditions);

    $sql = "SELECT aal.*, a.name as user_name, ac.platform, ac.account_name
            FROM api_audit_logs aal
            LEFT JOIN admins a ON aal.user_id = a.id
            LEFT JOIN api_connections ac ON aal.connection_id = ac.id
            WHERE $whereClause
            ORDER BY aal.created_at DESC
            LIMIT ?";
    $params[] = $limit;

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $logs = $stmt->fetchAll();

    success_response('Audit logs retrieved', [
        'logs' => $logs,
        'total' => count($logs)
    ]);
}

error_response('Method not allowed', 405);
