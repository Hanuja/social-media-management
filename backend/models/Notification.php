<?php
// Recipient-scoped notification data access.

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

class Notification
{
    private const VISIBLE = ' FROM notifications n
        LEFT JOIN admin_notification_reads r
          ON n.admin_id IS NULL AND r.admin_id = ? AND r.notification_id = n.id
        WHERE (n.admin_id IS NULL OR n.admin_id = ?)';

    private const IS_READ = '(CASE WHEN n.admin_id IS NULL THEN r.notification_id IS NOT NULL ELSE n.is_read END)';

    public static function forAdmin(int $adminId, int $limit = 20, bool $unreadOnly = false): array
    {
        return self::rows($adminId, min(50, max(1, $limit)), $unreadOnly, 0);
    }

    public static function paginate(int $adminId, int $page, int $limit, bool $unreadOnly = false): array
    {
        $page = max(1, $page);
        $limit = min(50, max(1, $limit));
        $stmt = db()->prepare('SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE NOT ' . self::IS_READ
            . ') AS unread_count' . self::VISIBLE);
        $stmt->execute([$adminId, $adminId]);
        $counts = $stmt->fetch();
        $unread = (int) $counts['unread_count'];
        $total = $unreadOnly ? $unread : (int) $counts['total'];

        // Skip out-of-range pages before multiplying to avoid offset overflow.
        $items = $total > 0 && $page - 1 <= intdiv($total - 1, $limit)
            ? self::rows($adminId, $limit, $unreadOnly, ($page - 1) * $limit)
            : [];

        return ['items' => $items, 'total' => $total, 'unread_count' => $unread, 'page' => $page, 'limit' => $limit];
    }

    public static function unreadCount(int $adminId): int
    {
        $stmt = db()->prepare('SELECT COUNT(*)' . self::VISIBLE . ' AND NOT ' . self::IS_READ);
        $stmt->execute([$adminId, $adminId]);
        return (int) $stmt->fetchColumn();
    }

    private static function rows(int $adminId, int $limit, bool $unreadOnly, int $offset): array
    {
        $sql = 'SELECT n.id, n.admin_id, n.type, n.title, n.message, n.link, n.created_at, '
            . self::IS_READ . ' AS is_read,
            CASE WHEN n.admin_id IS NULL THEN r.read_at ELSE n.read_at END AS read_at'
            . self::VISIBLE;
        if ($unreadOnly) $sql .= ' AND NOT ' . self::IS_READ;
        $stmt = db()->prepare($sql . ' ORDER BY n.created_at DESC, n.id DESC LIMIT ? OFFSET ?');
        $stmt->execute([$adminId, $adminId, $limit, $offset]);
        return $stmt->fetchAll();
    }

    /** @param list<int> $ids */
    public static function markReadMany(array $ids, int $adminId): int
    {
        return $ids === [] ? 0 : self::mark($adminId, $ids);
    }

    public static function markAllRead(int $adminId): int
    {
        return self::mark($adminId, []);
    }

    /** @param list<int> $ids Empty means all visible notifications. */
    private static function mark(int $adminId, array $ids): int
    {
        $filter = $ids === [] ? '' : ' AND id IN (' . implode(', ', array_fill(0, count($ids), 'CAST(? AS BIGINT)')) . ')';
        $stmt = db()->prepare(
            'WITH personal AS (
                SELECT id FROM notifications WHERE admin_id = ? AND NOT is_read' . $filter . ' ORDER BY id FOR UPDATE
             ), updated AS (
                UPDATE notifications n SET is_read = TRUE, read_at = NOW()
                FROM personal p WHERE n.id = p.id RETURNING 1
             ), inserted AS (
                INSERT INTO admin_notification_reads (admin_id, notification_id)
                SELECT CAST(? AS BIGINT), id FROM notifications WHERE admin_id IS NULL' . $filter . '
                ORDER BY id ON CONFLICT (admin_id, notification_id) DO NOTHING RETURNING 1
             )
             SELECT (SELECT COUNT(*) FROM updated) + (SELECT COUNT(*) FROM inserted)'
        );
        $stmt->execute([$adminId, ...$ids, $adminId, ...$ids]);
        return (int) $stmt->fetchColumn();
    }
}
