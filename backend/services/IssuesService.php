<?php
// Issues overview: district/language distribution, category timelines and official
// government updates. All counts come from collected PostgreSQL records; districts
// are only counted when a post carries a reliable district value.

declare(strict_types=1);

require_once __DIR__ . '/TrendingService.php';

class IssuesService
{
    private const ENGAGEMENT = 'COALESCE(SUM(COALESCE(d.likes, 0) + COALESCE(d.comments, 0) + COALESCE(d.shares, 0)), 0)';

    /** All 25 districts with post counts from posts that carry a reliable district value. */
    public static function districts(array $range, ?string $platform, bool $includeDemo): array
    {
        $args = [];
        $scope = TrendingService::scope($range, $platform, $includeDemo, $args);
        $stmt = db()->prepare(
            'SELECT dt.id, dt.slug, dt.name_en, dt.name_ta, dt.name_si, dt.province, dt.lat, dt.lng,
                    COUNT(d.id) AS posts, ' . self::ENGAGEMENT . ' AS engagement
             FROM districts dt
             LEFT JOIN detected_public_posts d
                    ON (lower(d.district) = dt.slug OR lower(d.district) = lower(dt.name_en)) AND ' . $scope . '
             GROUP BY dt.id ORDER BY dt.province, dt.name_en'
        );
        $stmt->execute($args);
        $districts = $stmt->fetchAll();

        $assignedArgs = [];
        $assignedScope = TrendingService::scope($range, $platform, $includeDemo, $assignedArgs);
        $assigned = db()->prepare("SELECT COUNT(*) FROM detected_public_posts d WHERE $assignedScope AND d.district IS NOT NULL AND d.district <> ''");
        $assigned->execute($assignedArgs);
        $assignedCount = (int) $assigned->fetchColumn();
        $total = TrendingService::sampleSize($range, $platform, $includeDemo);

        return [
            'districts' => $districts,
            'posts_with_district' => $assignedCount,
            'posts_without_district' => $total - $assignedCount,
            'note' => 'District counts only include posts whose source data reliably identifies a district.',
        ];
    }

    public static function languages(array $range, ?string $platform, bool $includeDemo): array
    {
        $args = [];
        $scope = TrendingService::scope($range, $platform, $includeDemo, $args);
        $stmt = db()->prepare("SELECT COALESCE(d.language, 'unknown') AS language, COUNT(*) AS posts
            FROM detected_public_posts d WHERE $scope GROUP BY 1 ORDER BY posts DESC");
        $stmt->execute($args);
        return $stmt->fetchAll();
    }

    /** Category detail: stats, daily activity, related hashtags/keywords, meetings, official updates, timeline. */
    public static function categoryDetail(string $slug, array $range, ?string $platform, bool $includeDemo): array
    {
        $category = TrendingService::categoryBySlug($slug);
        if (!$category) error_response('Category not found', 404);
        $categoryId = (int) $category['id'];

        $args = [];
        $scope = TrendingService::scope($range, $platform, $includeDemo, $args);
        $where = TrendingService::categoryWhere($categoryId, $scope, $args);

        $stats = db()->prepare("SELECT COUNT(*) AS posts, " . self::ENGAGEMENT . " AS engagement,
                MIN(d.published_at) AS first_seen, MAX(d.published_at) AS last_seen,
                string_agg(DISTINCT d.platform, ',') AS platforms
            FROM detected_public_posts d WHERE $where");
        $stats->execute($args);
        $row = $stats->fetch() ?: [];

        $daily = db()->prepare("SELECT d.detected_at::date::text AS day, COUNT(*) AS posts
            FROM detected_public_posts d WHERE $where GROUP BY 1 ORDER BY 1");
        $daily->execute($args);

        $tags = db()->prepare(
            "WITH tags AS (
                SELECT DISTINCT d.id, lower(m[1]) AS tag
                FROM detected_public_posts d
                CROSS JOIN LATERAL regexp_matches(d.content, '#([^\\s[:punct:]]+)', 'g') AS m
                WHERE $where
            )
            SELECT t.tag, COUNT(*) AS posts FROM tags t GROUP BY t.tag ORDER BY posts DESC, t.tag LIMIT 10"
        );
        $tags->execute($args);

        $terms = TrendingService::categoryTerms($categoryId);
        $keywordArgs = [];
        $keywordScope = TrendingService::scope($range, $platform, $includeDemo, $keywordArgs);
        $keywordArgs[] = $categoryId;
        $keywords = db()->prepare(
            "SELECT ik.keyword, ik.language, COUNT(d.id) AS posts
             FROM issue_keywords ik
             LEFT JOIN detected_public_posts d ON d.content ILIKE '%' || ik.keyword || '%' AND $keywordScope
             WHERE ik.category_id = ?
             GROUP BY ik.keyword, ik.language HAVING COUNT(d.id) > 0 ORDER BY posts DESC LIMIT 10"
        );
        $keywords->execute($keywordArgs);

        return [
            'category' => $category,
            'terms' => $terms,
            'stats' => [
                'posts' => (int) ($row['posts'] ?? 0),
                'engagement' => (int) ($row['engagement'] ?? 0),
                'first_seen' => $row['first_seen'] ?? null,
                'last_seen' => $row['last_seen'] ?? null,
                'platforms' => !empty($row['platforms']) ? explode(',', $row['platforms']) : [],
            ],
            'daily_posts' => $daily->fetchAll(),
            'top_hashtags' => $tags->fetchAll(),
            'matched_keywords' => $keywords->fetchAll(),
            'meetings' => TrendingService::meetings($categoryId, 1, 5)['items'],
            'government_updates' => self::governmentUpdates($categoryId, null, 1, 5)['items'],
            'timeline' => self::timeline($categoryId, 20),
            'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
            'include_demo' => $includeDemo,
        ];
    }

    /** Recorded issue timeline events (manual entries, official updates, detections). */
    public static function timeline(?int $categoryId, int $limit = 50): array
    {
        $where = '1=1';
        $args = [];
        if ($categoryId) {
            $where .= ' AND t.category_id = ?';
            $args[] = $categoryId;
        }
        $limit = max(1, min(200, $limit));
        $stmt = db()->prepare(
            "SELECT t.*, c.slug AS category_slug, c.name_en AS category_name
             FROM issue_timeline t LEFT JOIN issue_categories c ON c.id = t.category_id
             WHERE $where ORDER BY t.event_at DESC, t.id DESC LIMIT $limit"
        );
        $stmt->execute($args);
        return $stmt->fetchAll();
    }

    public static function governmentUpdates(?int $categoryId, ?string $q, int $page, int $limit): array
    {
        $where = '1=1';
        $args = [];
        if ($categoryId) {
            $where .= ' AND g.category_id = ?';
            $args[] = $categoryId;
        }
        if ($q !== null && $q !== '') {
            $where .= ' AND (g.title ILIKE ? OR g.summary ILIKE ? OR g.source_name ILIKE ?)';
            $like = '%' . $q . '%';
            array_push($args, $like, $like, $like);
        }
        $count = db()->prepare("SELECT COUNT(*) FROM government_updates g WHERE $where");
        $count->execute($args);
        $total = (int) $count->fetchColumn();
        $offset = ($page - 1) * $limit;
        $stmt = db()->prepare(
            "SELECT g.*, c.slug AS category_slug, c.name_en AS category_name
             FROM government_updates g LEFT JOIN issue_categories c ON c.id = g.category_id
             WHERE $where ORDER BY g.published_date DESC NULLS LAST, g.id DESC LIMIT $limit OFFSET $offset"
        );
        $stmt->execute($args);
        return ['items' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit];
    }

    /** Official updates must always carry a real source name + URL. */
    public static function createGovernmentUpdate(array $data, int $adminId): array
    {
        $title = trim((string) ($data['title'] ?? ''));
        $sourceName = trim((string) ($data['source_name'] ?? ''));
        $sourceUrl = trim((string) ($data['source_url'] ?? ''));
        if ($title === '' || mb_strlen($title) > 255) error_response('Title is required (max 255 characters).', 422);
        if ($sourceName === '' || mb_strlen($sourceName) > 160) error_response('Source name is required (max 160 characters).', 422);
        if (!str_starts_with($sourceUrl, 'https://') || !filter_var($sourceUrl, FILTER_VALIDATE_URL)) {
            error_response('A real https source URL is required for official updates.', 422);
        }
        $categoryId = isset($data['category_id']) && $data['category_id'] !== null && $data['category_id'] !== ''
            ? (int) $data['category_id'] : null;
        if ($categoryId !== null) {
            $check = db()->prepare('SELECT id FROM issue_categories WHERE id = ?');
            $check->execute([$categoryId]);
            if (!$check->fetchColumn()) error_response('Category not found.', 422);
        }
        $publishedDate = $data['published_date'] ?? null;
        if ($publishedDate !== null && $publishedDate !== '') {
            $publishedDate = (string) $publishedDate;
            $d = DateTime::createFromFormat('Y-m-d', $publishedDate);
            if (!$d || $d->format('Y-m-d') !== $publishedDate) error_response('published_date must be YYYY-MM-DD.', 422);
        } else {
            $publishedDate = null;
        }
        $summary = trim((string) ($data['summary'] ?? ''));
        $stmt = db()->prepare('INSERT INTO government_updates (title, summary, source_name, source_url, category_id, published_date, data_status, created_by)
            VALUES (?, ?, ?, ?, ?, ?, \'synced\', ?) RETURNING *');
        $stmt->execute([$title, $summary !== '' ? $summary : null, $sourceName, $sourceUrl, $categoryId, $publishedDate, $adminId]);
        return $stmt->fetch();
    }

    public static function deleteGovernmentUpdate(int $id): void
    {
        $stmt = db()->prepare('DELETE FROM government_updates WHERE id = ?');
        $stmt->execute([$id]);
        if (!$stmt->rowCount()) error_response('Government update not found.', 404);
    }

    /** Chart-ready analytics computed only from collected records. */
    public static function analytics(array $range, ?string $platform, bool $includeDemo): array
    {
        $args = [];
        $scope = TrendingService::scope($range, $platform, $includeDemo, $args);
        $daily = db()->prepare("SELECT d.detected_at::date::text AS day, COUNT(*) AS posts, " . self::ENGAGEMENT . " AS engagement
            FROM detected_public_posts d WHERE $scope GROUP BY 1 ORDER BY 1");
        $daily->execute($args);
        $platforms = db()->prepare("SELECT d.platform, COUNT(*) AS posts, " . self::ENGAGEMENT . " AS engagement
            FROM detected_public_posts d WHERE $scope GROUP BY d.platform ORDER BY posts DESC");
        $platforms->execute($args);
        $sentiment = db()->prepare("SELECT d.sentiment, COUNT(*) AS posts FROM detected_public_posts d WHERE $scope GROUP BY d.sentiment");
        $sentiment->execute($args);

        return [
            'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
            'sample_size' => TrendingService::sampleSize($range, $platform, $includeDemo),
            'authenticity' => TrendingService::authenticitySummary(),
            'include_demo' => $includeDemo,
            'category_distribution' => TrendingService::categories($range, $platform, $includeDemo),
            'daily_activity' => $daily->fetchAll(),
            'platform_distribution' => $platforms->fetchAll(),
            'hashtag_frequency' => TrendingService::hashtags($range, $platform, $includeDemo, null, 15),
            'language_distribution' => self::languages($range, $platform, $includeDemo),
            'district_distribution' => self::districts($range, $platform, $includeDemo),
            'sentiment' => $sentiment->fetchAll(),
        ];
    }
}