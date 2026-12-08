<?php
// Detected public post (monitoring feed) data access.

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

class DetectedPost
{
    public static function search(array $filters, int $page, int $limit): array
    {
        $where = ['1=1'];
        $args  = [];

        if (!empty($filters['platform'])) { $where[] = 'd.platform = ?'; $args[] = $filters['platform']; }
        if (!empty($filters['leader_id'])) { $where[] = 'd.leader_id = ?'; $args[] = (int) $filters['leader_id']; }
        if (!empty($filters['keyword_id'])) { $where[] = 'd.keyword_id = ?'; $args[] = (int) $filters['keyword_id']; }
        if (!empty($filters['sentiment'])) { $where[] = 'd.sentiment = ?'; $args[] = $filters['sentiment']; }
        if (!empty($filters['status'])) { $where[] = 'd.status = ?'; $args[] = $filters['status']; }
        if (!empty($filters['q'])) { $where[] = 'd.content ILIKE ?'; $args[] = '%' . $filters['q'] . '%'; }
        if (!empty($filters['date_from'])) { $where[] = 'd.published_at >= ?'; $args[] = $filters['date_from'] . ' 00:00:00'; }
        if (!empty($filters['date_to'])) { $where[] = 'd.published_at <= ?'; $args[] = $filters['date_to'] . ' 23:59:59'; }

        $whereSql = implode(' AND ', $where);

        $count = db()->prepare("SELECT COUNT(*) FROM detected_public_posts d WHERE $whereSql");
        $count->execute($args);
        $total = (int) $count->fetchColumn();

        $offset = ($page - 1) * $limit;
        $stmt = db()->prepare(
            "SELECT d.*, l.name AS leader_name, l.party AS leader_party, k.keyword
             FROM detected_public_posts d
             LEFT JOIN tracked_leaders l ON l.id = d.leader_id
             LEFT JOIN tracked_keywords k ON k.id = d.keyword_id
             WHERE $whereSql
             ORDER BY d.published_at DESC NULLS LAST, d.detected_at DESC
             LIMIT $limit OFFSET $offset"
        );
        $stmt->execute($args);

        return ['items' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit];
    }

    private static function scope(?array $range, ?string $platform, array &$args): string
    {
        $filter = 'TRUE';
        if ($range) {
            $filter .= " AND d.detected_at >= CAST(? AS date) AND d.detected_at < CAST(? AS date) + INTERVAL '1 day'";
            $args = [$range['from'], $range['to']];
        }
        if ($platform) {
            $filter .= ' AND d.platform = ?';
            $args[] = $platform;
        }
        return $filter;
    }

    public static function recent(int $limit = 10, ?array $range = null, ?string $platform = null): array
    {
        $args = [];
        $scope = self::scope($range, $platform, $args);
        $stmt = db()->prepare("SELECT d.*, l.name AS leader_name, l.party AS leader_party
             FROM detected_public_posts d LEFT JOIN tracked_leaders l ON l.id = d.leader_id
             WHERE $scope ORDER BY d.detected_at DESC, d.id DESC LIMIT " . (int) $limit);
        $stmt->execute($args);
        return $stmt->fetchAll();
    }

    public static function stats(?array $range = null, ?string $platform = null): array
    {
        $args = [];
        $scope = self::scope($range, $platform, $args);
        $stmt = db()->prepare("SELECT COUNT(*) AS total,
                    COUNT(*) FILTER (WHERE sentiment = 'positive') AS positive,
                    COUNT(*) FILTER (WHERE sentiment = 'negative') AS negative,
                    COUNT(*) FILTER (WHERE sentiment = 'neutral') AS neutral,
                    COUNT(*) FILTER (WHERE status = 'new') AS new_count,
                    COUNT(*) FILTER (WHERE status = 'verified') AS verified,
                    COUNT(DISTINCT platform) AS platforms,
                    COALESCE(SUM(likes + comments + shares),0) AS total_engagement
             FROM detected_public_posts d WHERE $scope");
        $stmt->execute($args);
        return $stmt->fetch();
    }

    public static function dashboardSeries(array $range, ?string $platform): array
    {
        $args = [];
        $scope = self::scope($range, $platform, $args);
        $data = [];
        $queries = [
            'sentiment_trend' => "SELECT d.detected_at::date::text AS day, COUNT(*) AS posts, COUNT(*) AS total,
                COUNT(*) FILTER (WHERE d.sentiment = 'positive') AS positive,
                COUNT(*) FILTER (WHERE d.sentiment = 'neutral') AS neutral,
                COUNT(*) FILTER (WHERE d.sentiment = 'negative') AS negative
                FROM detected_public_posts d WHERE $scope GROUP BY 1 ORDER BY 1",
            'engagement_by_platform' => "SELECT d.platform, COUNT(*) AS posts, COALESCE(SUM(d.likes), 0) AS likes,
                COALESCE(SUM(d.comments), 0) AS comments, COALESCE(SUM(d.shares), 0) AS shares, COALESCE(SUM(d.impressions), 0) AS impressions
                FROM detected_public_posts d WHERE $scope GROUP BY d.platform ORDER BY posts DESC, d.platform",
            'top_leaders' => "SELECT l.id, l.name, l.party, COUNT(d.id) AS posts,
                COALESCE(SUM(d.likes + d.comments + d.shares), 0) AS engagement
                FROM detected_public_posts d JOIN tracked_leaders l ON l.id = d.leader_id
                WHERE l.is_active AND $scope GROUP BY l.id, l.name, l.party ORDER BY engagement DESC, l.id LIMIT 5",
        ];
        foreach ($queries as $key => $sql) {
            $stmt = db()->prepare($sql);
            $stmt->execute($args);
            $data[$key] = $stmt->fetchAll();
        }
        $data['daily_posts'] = array_map(static fn(array $row) => ['day' => $row['day'], 'posts' => $row['posts']], $data['sentiment_trend']);
        return $data;
    }

    public static function byPlatform(): array
    {
        return db()->query(
            'SELECT platform, COUNT(*) AS posts, COALESCE(SUM(likes + comments + shares),0) AS engagement
             FROM detected_public_posts GROUP BY platform ORDER BY posts DESC'
        )->fetchAll();
    }

    public static function dailyCounts(int $days = 14): array
    {
        return db()->query(
            "SELECT to_char(detected_at::date, 'YYYY-MM-DD') AS day, COUNT(*) AS posts
             FROM detected_public_posts
             WHERE detected_at >= NOW() - INTERVAL '$days days'
             GROUP BY 1 ORDER BY 1"
        )->fetchAll();
    }
}
