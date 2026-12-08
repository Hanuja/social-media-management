<?php
// Content (owned social posts, scheduling, publishing) data access.

declare(strict_types=1);

require_once(__DIR__ . '/../config/database.php');

class Post
{
    public static function stats(): array
    {
        return db()->query(
            "SELECT COUNT(*) AS total,
                    COUNT(*) FILTER (WHERE status = 'draft') AS drafts,
                    COUNT(*) FILTER (WHERE status = 'pending') AS pending,
                    COUNT(*) FILTER (WHERE status = 'approved') AS approved,
                    COUNT(*) FILTER (WHERE status = 'rejected') AS rejected
             FROM social_posts"
        )->fetch();
    }

    public static function byStatus(): array
    {
        return db()->query(
            'SELECT status, COUNT(*) AS count FROM social_posts GROUP BY status ORDER BY count DESC'
        )->fetchAll();
    }

    public static function recent(int $limit = 8): array
    {
        return db()->query(
            "SELECT p.*, a.name AS author_name
             FROM social_posts p LEFT JOIN admins a ON a.id = p.author_id
             ORDER BY p.created_at DESC LIMIT " . (int) $limit
        )->fetchAll();
    }

    private static function scopePlatform(?string $platform, array &$args): string
    {
        if (!$platform) return '';
        array_push($args, $platform, $platform);
        return ' AND (EXISTS (SELECT 1 FROM post_targets pt JOIN social_accounts a ON a.id = pt.account_id
                       WHERE pt.post_id = p.id AND a.platform = ?)
                      OR EXISTS (SELECT 1 FROM social_accounts a WHERE a.id = p.account_id AND a.platform = ?))';
    }

    public static function dashboardContent(array $range, ?string $platform): array
    {
        $args = [$range['from'], $range['to']];
        $platformSql = self::scopePlatform($platform, $args);
        $stmt = db()->prepare("SELECT p.status, COUNT(*) AS count FROM social_posts p
            WHERE p.created_at >= CAST(? AS date) AND p.created_at < CAST(? AS date) + INTERVAL '1 day' $platformSql
            GROUP BY p.status ORDER BY p.status");
        $stmt->execute($args);
        $states = $stmt->fetchAll();
        $stats = ['total' => 0, 'drafts' => 0, 'pending' => 0, 'approved' => 0, 'rejected' => 0, 'partial' => 0, 'published' => 0];
        foreach ($states as $row) {
            $count = (int) $row['count'];
            $stats['total'] += $count;
            $stats[$row['status'] === 'draft' ? 'drafts' : $row['status']] = $count;
        }
        return ['stats' => $stats, 'by_status' => $states];
    }

    public static function scheduledUpcoming(int $limit = 8, ?string $platform = null): array
    {
        $args = [];
        $targetFilter = '';
        $platformSql = '';
        if ($platform !== null) {
            $targetFilter = ' AND candidate.platform = ?';
            $platformSql = ' AND a.id IS NOT NULL';
            $args[] = $platform;
        }
        $stmt = db()->prepare("SELECT s.*, p.content, p.title, a.account_name, a.platform, a.handle,
                    COUNT(*) OVER () AS upcoming_count
             FROM scheduled_posts s JOIN social_posts p ON p.id = s.post_id
             LEFT JOIN LATERAL (
                 SELECT candidate.id, candidate.account_name, candidate.platform, candidate.handle
                 FROM social_accounts candidate
                 WHERE (candidate.id = p.account_id OR EXISTS (
                     SELECT 1 FROM post_targets pt WHERE pt.post_id = p.id AND pt.account_id = candidate.id
                 )) $targetFilter
                 ORDER BY (candidate.id = p.account_id) DESC NULLS LAST, candidate.id LIMIT 1
             ) a ON TRUE
             WHERE s.status = 'scheduled' AND s.scheduled_for > NOW() $platformSql
             ORDER BY s.scheduled_for ASC, s.id ASC LIMIT " . (int) $limit);
        $stmt->execute($args);
        return $stmt->fetchAll();
    }

    public static function publishedStats(?array $range = null, ?string $platform = null): array
    {
        $filter = 'NOT pp.is_demo';
        $args = [];
        if ($range) {
            $filter .= " AND pp.published_at >= CAST(? AS date) AND pp.published_at < CAST(? AS date) + INTERVAL '1 day'";
            $args = [$range['from'], $range['to']];
        }
        if ($platform !== null) {
            $filter .= ' AND pp.platform = ?';
            $args[] = $platform;
        }
        $stmt = db()->prepare("SELECT COUNT(*) AS published,
                COALESCE(SUM(pp.likes), 0) AS likes, COALESCE(SUM(pp.comments), 0) AS comments,
                COALESCE(SUM(pp.shares), 0) AS shares, COALESCE(SUM(pp.impressions), 0) AS impressions
             FROM published_posts pp WHERE $filter");
        $stmt->execute($args);
        return $stmt->fetch();
    }

    public static function publishedByPlatform(?array $range = null, ?string $platform = null): array
    {
        $args = [];
        $filter = 'TRUE';
        if ($range) {
            $filter .= " AND NOT is_demo AND published_at >= CAST(? AS date) AND published_at < CAST(? AS date) + INTERVAL '1 day'";
            $args = [$range['from'], $range['to']];
        }
        if ($platform !== null) {
            $filter .= ' AND platform = ?';
            $args[] = $platform;
        }
        $stmt = db()->prepare("SELECT platform, COUNT(*) AS posts,
                COALESCE(SUM(likes),0) AS likes, COALESCE(SUM(comments),0) AS comments, COALESCE(SUM(shares),0) AS shares
             FROM published_posts WHERE $filter GROUP BY platform ORDER BY posts DESC, platform");
        $stmt->execute($args);
        return $stmt->fetchAll();
    }
}
