<?php
// Admin activity log data access.

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

class ActivityLog
{
    public static function log(?int $adminId, string $action, ?string $entityType = null, ?int $entityId = null, ?string $description = null): void
    {
        $stmt = db()->prepare(
            'INSERT INTO admin_activity_logs (admin_id, action, entity_type, entity_id, description, ip_address, user_agent)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $adminId, $action, $entityType, $entityId, $description,
            $_SERVER['REMOTE_ADDR'] ?? null,
            substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 500),
        ]);
    }

    // Dashboard projection: never include actor identities, entity IDs, network metadata or free-form descriptions.
    public static function recent(int $limit = 10): array
    {
        $stmt = db()->prepare(
            "SELECT id, action, entity_type, created_at, 'activity' AS source
             FROM admin_activity_logs ORDER BY created_at DESC, id DESC LIMIT ?"
        );
        $stmt->execute([min(50, max(1, $limit))]);
        return $stmt->fetchAll();
    }

    // Raw audit data: call only from an endpoint gated to super_admin.
    public static function auditPage(int $page, int $limit, string $search = '', string $action = ''): array
    {
        $page = max(1, $page);
        $limit = min(50, max(1, $limit));
        $from = ' FROM admin_activity_logs a LEFT JOIN admins ad ON ad.id = a.admin_id WHERE TRUE';
        $args = [];
        if ($action !== '') {
            $from .= ' AND a.action = ?';
            $args[] = $action;
        }
        if ($search !== '') {
            $from .= " AND strpos(lower(concat_ws(' ', ad.name, ad.email, a.action, a.description)), lower(?)) > 0";
            $args[] = $search;
        }

        $stmt = db()->prepare('SELECT COUNT(*)' . $from);
        $stmt->execute($args);
        $total = (int) $stmt->fetchColumn();
        $items = [];
        if ($total > 0 && $page - 1 <= intdiv($total - 1, $limit)) {
            $stmt = db()->prepare(
                'SELECT a.id, a.admin_id, a.action, a.entity_type, a.entity_id, a.description, a.ip_address,
                        a.user_agent, a.created_at, ad.name AS admin_name, ad.email AS admin_email'
                . $from . ' ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?'
            );
            $stmt->execute([...$args, $limit, ($page - 1) * $limit]);
            $items = $stmt->fetchAll();
        }

        return ['items' => $items, 'total' => $total, 'page' => $page, 'limit' => $limit];
    }

    public static function countToday(): int
    {
        return (int) db()->query(
            "SELECT COUNT(*) FROM admin_activity_logs WHERE created_at::date = CURRENT_DATE"
        )->fetchColumn();
    }
}
