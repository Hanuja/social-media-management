<?php

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

class SocialAccount
{
    private const STATUS = "CASE
        WHEN NOT is_demo AND status = 'connected' AND (platform_account_id IS NULL OR access_token_encrypted IS NULL) THEN 'disconnected'
        WHEN NOT is_demo AND status = 'connected' AND token_expires_at <= NOW() THEN 'expired'
        ELSE status END";
    private const SAFE_COLS = 'id, platform, account_name, handle, profile_image_url, is_demo, followers_count, following_count, posts_count, video_views_count, last_synced_at, connected_at, created_at, updated_at, platform_account_id IS NOT NULL AS has_identity, refresh_token_encrypted IS NOT NULL AS can_refresh, ' . self::STATUS . ' AS status';

    public static function all(): array
    {
        return db()->query('SELECT ' . self::SAFE_COLS . ' FROM social_accounts ORDER BY platform, account_name')->fetchAll();
    }

    public static function byPlatform(string $platform): array
    {
        $stmt = db()->prepare('SELECT ' . self::SAFE_COLS . ' FROM social_accounts WHERE platform = ? ORDER BY account_name');
        $stmt->execute([$platform]);
        return $stmt->fetchAll();
    }

    public static function countsByPlatform(): array
    {
        return db()->query(
            'SELECT platform, COUNT(*) AS accounts, COALESCE(SUM(followers_count),0) AS followers
             FROM social_accounts WHERE (' . self::STATUS . ") = 'connected' GROUP BY platform ORDER BY platform"
        )->fetchAll();
    }

    public static function platformStats(): array
    {
        return db()->query("SELECT platform, COUNT(*) AS accounts,
                 COUNT(*) FILTER (WHERE status = 'connected') AS connected,
                 COUNT(*) FILTER (WHERE status = 'expired') AS expired,
                 COUNT(*) FILTER (WHERE status = 'disconnected') AS disconnected,
                 SUM(followers_count) FILTER (WHERE status = 'connected') AS followers,
                 SUM(posts_count) FILTER (WHERE status = 'connected') AS posts
             FROM (SELECT platform, followers_count, posts_count, " . self::STATUS . " AS status
                   FROM social_accounts WHERE NOT is_demo) live
             GROUP BY platform ORDER BY platform")->fetchAll();
    }

    public static function totals(): array
    {
        return db()->query(
            "SELECT COUNT(*) AS accounts,
                    COUNT(*) FILTER (WHERE status = 'connected') AS connected,
                    COUNT(*) FILTER (WHERE status = 'error') AS errors,
                    COALESCE(SUM(followers_count),0) AS followers
             FROM (SELECT followers_count, " . self::STATUS . ' AS status FROM social_accounts) accounts'
        )->fetch();
    }

    public static function profile(int $id): ?array
    {
        $stmt = db()->prepare('SELECT ' . self::SAFE_COLS . ", CASE WHEN platform = 'facebook' AND NOT is_demo
            THEN platform_account_id END AS facebook_page_id FROM social_accounts WHERE id = ?");
        $stmt->execute([$id]);
        return $stmt->fetch() ?: null;
    }

    public static function history(int $id, bool $demo): array
    {
        $snapshots = db()->prepare('SELECT synced_at, followers_count, following_count, posts_count, video_views_count
            FROM social_account_snapshots WHERE account_id = ? ORDER BY synced_at DESC LIMIT 90');
        $snapshots->execute([$id]);
        $publications = db()->prepare('SELECT id, description, published_at FROM published_posts
            WHERE account_id = ? AND is_demo = ? ORDER BY published_at DESC, id DESC LIMIT 20');
        $publications->execute([$id, $demo ? 'true' : 'false']);
        return ['snapshots' => array_reverse($snapshots->fetchAll()), 'publications' => $publications->fetchAll()];
    }

    public static function syncLogs(int $id, int $limit, int $offset): array
    {
        $count = db()->prepare('SELECT COUNT(*) FROM sync_logs WHERE account_id = ?');
        $count->execute([$id]);
        $logs = db()->prepare('SELECT id, status, records_synced, error_message, started_at, finished_at FROM sync_logs
            WHERE account_id = ? ORDER BY started_at DESC, id DESC LIMIT ? OFFSET ?');
        $logs->bindValue(1, $id, PDO::PARAM_INT);
        $logs->bindValue(2, $limit, PDO::PARAM_INT);
        $logs->bindValue(3, $offset, PDO::PARAM_INT);
        $logs->execute();
        return ['items' => $logs->fetchAll(), 'total' => (int) $count->fetchColumn()];
    }

    public static function find(int $id): ?array
    {
        $stmt = db()->prepare('SELECT * FROM social_accounts WHERE id = ?');
        $stmt->execute([$id]);
        return $stmt->fetch() ?: null;
    }
}
