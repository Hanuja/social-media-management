<?php
// Trending intelligence: hashtag/keyword/category aggregation computed ONLY from
// collected posts. Demo rows are excluded from live stats unless explicitly requested.

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/date_range.php';

class TrendingService
{
    /** WHERE fragment for a collection-time window + platform + authenticity scope. */
    public static function scope(array $range, ?string $platform, bool $includeDemo, array &$args, string $alias = 'd'): string
    {
        $sql = "$alias.detected_at >= CAST(? AS date) AND $alias.detected_at < CAST(? AS date) + INTERVAL '1 day'";
        $args = [$range['from'], $range['to']];
        if ($platform) {
            $sql .= " AND $alias.platform = ?";
            $args[] = $platform;
        }
        if (!$includeDemo) {
            $sql .= " AND $alias.data_status <> 'demo'";
        }
        return $sql;
    }

    public static function sampleSize(array $range, ?string $platform, bool $includeDemo): int
    {
        $args = [];
        $scope = self::scope($range, $platform, $includeDemo, $args);
        $stmt = db()->prepare("SELECT COUNT(*) FROM detected_public_posts d WHERE $scope");
        $stmt->execute($args);
        return (int) $stmt->fetchColumn();
    }

    public static function authenticitySummary(): array
    {
        $rows = db()->query('SELECT data_status, COUNT(*) AS c FROM detected_public_posts GROUP BY data_status')->fetchAll();
        $out = ['live' => 0, 'synced' => 0, 'demo' => 0, 'unavailable' => 0];
        foreach ($rows as $r) {
            $out[$r['data_status']] = (int) $r['c'];
        }
        return $out;
    }

    /** Hashtags extracted from actual post content, one count per post per tag. */
    private static function hashtagCounts(string $scope, array $args): array
    {
        $stmt = db()->prepare(
            "WITH tags AS (
                SELECT DISTINCT d.id, lower(m[1]) AS tag
                FROM detected_public_posts d
                CROSS JOIN LATERAL regexp_matches(d.content, '#([^\\s[:punct:]]+)', 'g') AS m
                WHERE $scope
            )
            SELECT t.tag, COUNT(*) AS posts,
                   COALESCE(SUM(COALESCE(d.likes, 0) + COALESCE(d.comments, 0) + COALESCE(d.shares, 0)), 0) AS engagement,
                   string_agg(DISTINCT d.platform, ',') AS platforms
            FROM tags t JOIN detected_public_posts d ON d.id = t.id
            GROUP BY t.tag ORDER BY posts DESC, engagement DESC, t.tag"
        );
        $stmt->execute($args);
        $out = [];
        foreach ($stmt->fetchAll() as $r) {
            $out[$r['tag']] = $r;
        }
        return $out;
    }

    public static function hashtags(array $range, ?string $platform, bool $includeDemo, ?string $q = null, int $limit = 50, ?int $categoryId = null, ?string $language = null, ?string $trend = null): array
    {
        $args = [];
        $current = self::hashtagCounts(self::scope($range, $platform, $includeDemo, $args), $args);

        $prevRange = ['from' => $range['prev_from'], 'to' => $range['prev_to']];
        $prevArgs = [];
        $previous = self::hashtagCounts(self::scope($prevRange, $platform, $includeDemo, $prevArgs), $prevArgs);

        $sample = self::sampleSize($range, $platform, $includeDemo);
        $sectors = self::hashtagSectors();

        $items = [];
        foreach ($current as $tag => $row) {
            if ($q !== null && $q !== '' && stripos($tag, $q) === false) continue;
            $lang = self::tagLanguage($tag);
            if ($language !== null && $language !== '' && $lang !== $language) continue;
            $tagSectors = $sectors[$tag] ?? [];
            if ($categoryId && !in_array($categoryId, array_column($tagSectors, 'id'), true)) continue;
            $posts = (int) $row['posts'];
            $prevPosts = (int) ($previous[$tag]['posts'] ?? 0);
            $growth = pct_change($posts, $prevPosts);
            $class = self::classifyTrend($posts, $prevPosts, $growth, $sample);
            if ($trend !== null && $trend !== '' && $class !== $trend) continue;
            $items[] = [
                'hashtag'     => $tag,
                'posts'       => $posts,
                'engagement'  => (int) $row['engagement'],
                'platforms'   => explode(',', $row['platforms']),
                'prev_posts'  => $prevPosts,
                'growth_pct'  => $growth,
                'is_new'      => $prevPosts === 0,
                'language'    => $lang,
                'sectors'     => $tagSectors,
                'trend'       => $class,
                'source'      => 'real',
            ];
        }
        return array_slice($items, 0, $limit);
    }

    /**
     * Trend classification from real period-over-period counts.
     * Window: selected range vs the previous equivalent range. Thresholds are fixed
     * and documented; small samples are never labelled trending.
     */
    public static function classifyTrend(int $posts, int $prevPosts, ?float $growthPct, int $sampleSize): string
    {
        if ($posts < 5 || $sampleSize < 20) return 'insufficient';
        if ($prevPosts === 0) return 'rising';
        if ($growthPct === null) return 'insufficient';
        if ($growthPct >= 50) return 'trending';
        if ($growthPct >= 15) return 'rising';
        if ($growthPct <= -15) return 'declining';
        return 'stable';
    }

    public static function tagLanguage(string $tag): string
    {
        if (preg_match('/[\x{0B80}-\x{0BFF}]/u', $tag)) return 'ta';
        if (preg_match('/[\x{0D80}-\x{0DFF}]/u', $tag)) return 'si';
        return 'en';
    }

    /** Hashtag -> sector links (auto-derived from collected posts + admin corrections). */
    public static function hashtagSectors(): array
    {
        $rows = db()->query(
            'SELECT hm.hashtag, hm.category_id AS id, hm.matched_via, hm.posts, c.slug, c.name_en
             FROM hashtag_sector_matches hm JOIN issue_categories c ON c.id = hm.category_id
             ORDER BY hm.posts DESC, c.sort_order'
        )->fetchAll();
        $out = [];
        foreach ($rows as $r) {
            $r['id'] = (int) $r['id'];
            $r['posts'] = (int) $r['posts'];
            $out[$r['hashtag']][] = $r;
        }
        return $out;
    }

    /** Seed monitoring hashtags (admin dictionary) with observed usage — never mixed into real trends. */
    public static function seedHashtags(array $range, ?string $platform, bool $includeDemo): array
    {
        $rows = db()->query(
            'SELECT h.hashtag, h.language, h.category_id, c.slug AS category_slug, c.name_en AS category_name
             FROM issue_hashtags h LEFT JOIN issue_categories c ON c.id = h.category_id
             ORDER BY h.category_id, h.hashtag'
        )->fetchAll();
        $args = [];
        $counts = self::hashtagCounts(self::scope($range, $platform, $includeDemo, $args), $args);
        foreach ($rows as &$r) {
            $tag = strtolower(ltrim($r['hashtag'], '#'));
            $r['posts'] = (int) ($counts[$tag]['posts'] ?? 0);
            $r['observed'] = $r['posts'] > 0;
        }
        return $rows;
    }

    /** Daily usage history from stored snapshots (real collected counts per day). */
    public static function hashtagHistory(string $tag, bool $includeDemo, int $days = 90): array
    {
        $days = max(7, min(365, $days));
        $stmt = db()->prepare(
            "SELECT snapshot_day::text AS day, posts, engagement, sample_size
             FROM hashtag_trend_snapshots
             WHERE hashtag = ? AND platform = 'all' AND include_demo = ?
               AND snapshot_day >= CURRENT_DATE - (?::int - 1)
             ORDER BY snapshot_day"
        );
        $stmt->execute([$tag, $includeDemo ? 'true' : 'false', $days]);
        return $stmt->fetchAll();
    }

    /** Co-occurring hashtags and keywords from the same collected posts. */
    public static function hashtagRelated(string $tag, array $range, ?string $platform, bool $includeDemo, int $limit = 10): array
    {
        $limit = max(1, min(30, $limit));
        $args = [];
        $scope = self::scope($range, $platform, $includeDemo, $args);
        $pattern = '#' . $tag . '(?=[[:space:][:punct:]]|$)';
        $args[] = $pattern;
        $args[] = $tag;
        $tags = db()->prepare(
            "SELECT hm.hashtag, COUNT(DISTINCT hm.post_id) AS posts
             FROM detected_public_posts d JOIN post_hashtag_matches hm ON hm.post_id = d.id
             WHERE $scope AND d.content ~* ? AND hm.hashtag <> ?
             GROUP BY hm.hashtag ORDER BY posts DESC, hm.hashtag LIMIT $limit"
        );
        $tags->execute($args);
        $kwArgs = [];
        $kwScope = self::scope($range, $platform, $includeDemo, $kwArgs);
        $kwArgs[] = $pattern;
        $keywords = db()->prepare(
            "SELECT km.keyword_text AS keyword, km.language, COUNT(DISTINCT km.post_id) AS posts
             FROM detected_public_posts d JOIN post_keyword_matches km ON km.post_id = d.id
             WHERE $scope AND d.content ~* ?
             GROUP BY km.keyword_text, km.language ORDER BY posts DESC LIMIT $limit"
        );
        $keywords->execute($kwArgs);
        return ['hashtags' => $tags->fetchAll(), 'keywords' => $keywords->fetchAll()];
    }

    public static function validTag(string $tag): string
    {
        $tag = strtolower(ltrim(trim($tag), '#'));
        if ($tag === '' || !preg_match('/^[\p{L}\p{M}\p{N}_]+$/u', $tag) || mb_strlen($tag) > 180) {
            error_response('Invalid hashtag.', 422);
        }
        return $tag;
    }

    /** Original collected posts whose content actually contains the hashtag. */
    public static function hashtagPosts(string $tag, array $range, ?string $platform, bool $includeDemo, int $page, int $limit): array
    {
        $args = [];
        $scope = self::scope($range, $platform, $includeDemo, $args);
        $pattern = '#' . $tag . '(?=[[:space:][:punct:]]|$)';
        $where = "$scope AND d.content ~* ?";
        $args[] = $pattern;

        $count = db()->prepare("SELECT COUNT(*) FROM detected_public_posts d WHERE $where");
        $count->execute($args);
        $total = (int) $count->fetchColumn();

        $offset = ($page - 1) * $limit;
        $stmt = db()->prepare(
            "SELECT d.*, l.name AS leader_name, l.party AS leader_party, k.keyword AS tracked_keyword, c.slug AS category_slug, c.name_en AS category_name
             FROM detected_public_posts d
             LEFT JOIN tracked_leaders l ON l.id = d.leader_id
             LEFT JOIN tracked_keywords k ON k.id = d.keyword_id
             LEFT JOIN issue_categories c ON c.id = d.category_id
             WHERE $where
             ORDER BY d.published_at DESC NULLS LAST, d.detected_at DESC
             LIMIT $limit OFFSET $offset"
        );
        $stmt->execute($args);
        return ['items' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit];
    }

    public static function hashtagDetail(string $tag, array $range, ?string $platform, bool $includeDemo): array
    {
        $args = [];
        $scope = self::scope($range, $platform, $includeDemo, $args);
        $pattern = '#' . $tag . '(?=[[:space:][:punct:]]|$)';
        $args[] = $pattern;
        $stmt = db()->prepare(
            "SELECT COUNT(*) AS posts,
                    COALESCE(SUM(COALESCE(d.likes, 0) + COALESCE(d.comments, 0) + COALESCE(d.shares, 0)), 0) AS engagement,
                    COALESCE(SUM(d.likes), 0) AS likes, COALESCE(SUM(d.comments), 0) AS comments, COALESCE(SUM(d.shares), 0) AS shares,
                    MIN(d.published_at) AS first_seen, MAX(d.published_at) AS last_seen,
                    string_agg(DISTINCT d.platform, ',') AS platforms
             FROM detected_public_posts d WHERE $scope AND d.content ~* ?"
        );
        $stmt->execute($args);
        $stats = $stmt->fetch() ?: [];

        $dailyStmt = db()->prepare(
            "SELECT d.detected_at::date::text AS day, COUNT(*) AS posts
             FROM detected_public_posts d WHERE $scope AND d.content ~* ?
             GROUP BY 1 ORDER BY 1"
        );
        $dailyStmt->execute($args);

        $prevRange = ['from' => $range['prev_from'], 'to' => $range['prev_to']];
        $prevArgs = [];
        $prevScope = self::scope($prevRange, $platform, $includeDemo, $prevArgs);
        $prevArgs[] = $pattern;
        $prevStmt = db()->prepare("SELECT COUNT(*) FROM detected_public_posts d WHERE $prevScope AND d.content ~* ?");
        $prevStmt->execute($prevArgs);
        $prevPosts = (int) $prevStmt->fetchColumn();

        $posts = (int) ($stats['posts'] ?? 0);
        $growth = pct_change($posts, $prevPosts);
        $sample = self::sampleSize($range, $platform, $includeDemo);
        return [
            'hashtag'    => $tag,
            'posts'      => $posts,
            'engagement' => (int) ($stats['engagement'] ?? 0),
            'likes'      => (int) ($stats['likes'] ?? 0),
            'comments'   => (int) ($stats['comments'] ?? 0),
            'shares'     => (int) ($stats['shares'] ?? 0),
            'platforms'  => !empty($stats['platforms']) ? explode(',', $stats['platforms']) : [],
            'first_seen' => $stats['first_seen'] ?? null,
            'last_seen'  => $stats['last_seen'] ?? null,
            'prev_posts' => $prevPosts,
            'growth_pct' => $growth,
            'daily_posts' => $dailyStmt->fetchAll(),
            'language'   => self::tagLanguage($tag),
            'trend'      => self::classifyTrend($posts, $prevPosts, $growth, $sample),
            'sectors'    => self::hashtagSectors()[$tag] ?? [],
            'source'     => 'real',
        ];
    }

    /** Tracked keywords ranked by actual matching collected posts in the period. */
    public static function keywords(array $range, ?string $platform, bool $includeDemo, ?string $q = null, int $limit = 50): array
    {
        $args = [];
        $scope = self::scope($range, $platform, $includeDemo, $args);
        $sql = "SELECT k.id, k.keyword, k.platform, k.category_id, c.slug AS category_slug, c.name_en AS category_name,
                       COUNT(d.id) AS posts,
                       COALESCE(SUM(COALESCE(d.likes, 0) + COALESCE(d.comments, 0) + COALESCE(d.shares, 0)), 0) AS engagement,
                       MAX(d.detected_at) AS last_detected_at
                FROM tracked_keywords k
                LEFT JOIN issue_categories c ON c.id = k.category_id
                LEFT JOIN detected_public_posts d ON d.content ILIKE '%' || k.keyword || '%' AND $scope
                WHERE k.is_active";
        if ($q !== null && $q !== '') {
            $sql .= ' AND k.keyword ILIKE ?';
            $args[] = '%' . $q . '%';
        }
        $sql .= ' GROUP BY k.id, k.keyword, k.platform, k.category_id, c.slug, c.name_en
                  ORDER BY posts DESC, engagement DESC, k.id LIMIT ' . (int) $limit;
        $stmt = db()->prepare($sql);
        $stmt->execute($args);
        return $stmt->fetchAll();
    }

    public static function keywordPosts(string $keyword, array $range, ?string $platform, bool $includeDemo, int $page, int $limit): array
    {
        $args = [];
        $scope = self::scope($range, $platform, $includeDemo, $args);
        $where = "$scope AND d.content ILIKE ?";
        $args[] = '%' . $keyword . '%';

        $count = db()->prepare("SELECT COUNT(*) FROM detected_public_posts d WHERE $where");
        $count->execute($args);
        $total = (int) $count->fetchColumn();

        $offset = ($page - 1) * $limit;
        $stmt = db()->prepare(
            "SELECT d.*, l.name AS leader_name, l.party AS leader_party, k.keyword AS tracked_keyword, c.slug AS category_slug, c.name_en AS category_name
             FROM detected_public_posts d
             LEFT JOIN tracked_leaders l ON l.id = d.leader_id
             LEFT JOIN tracked_keywords k ON k.id = d.keyword_id
             LEFT JOIN issue_categories c ON c.id = d.category_id
             WHERE $where
             ORDER BY d.published_at DESC NULLS LAST, d.detected_at DESC
             LIMIT $limit OFFSET $offset"
        );
        $stmt->execute($args);
        return ['items' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit];
    }

    public static function keywordDetail(string $keyword, array $range, ?string $platform, bool $includeDemo): array
    {
        $args = [];
        $scope = self::scope($range, $platform, $includeDemo, $args);
        $args[] = '%' . $keyword . '%';
        $stmt = db()->prepare(
            "SELECT COUNT(*) AS posts,
                    COALESCE(SUM(COALESCE(d.likes, 0) + COALESCE(d.comments, 0) + COALESCE(d.shares, 0)), 0) AS engagement,
                    MIN(d.published_at) AS first_seen, MAX(d.published_at) AS last_seen,
                    string_agg(DISTINCT d.platform, ',') AS platforms
             FROM detected_public_posts d WHERE $scope AND d.content ILIKE ?"
        );
        $stmt->execute($args);
        $stats = $stmt->fetch() ?: [];

        $prevRange = ['from' => $range['prev_from'], 'to' => $range['prev_to']];
        $prevArgs = [];
        $prevScope = self::scope($prevRange, $platform, $includeDemo, $prevArgs);
        $prevArgs[] = '%' . $keyword . '%';
        $prevStmt = db()->prepare("SELECT COUNT(*) FROM detected_public_posts d WHERE $prevScope AND d.content ILIKE ?");
        $prevStmt->execute($prevArgs);
        $prevPosts = (int) $prevStmt->fetchColumn();

        $posts = (int) ($stats['posts'] ?? 0);
        return [
            'keyword'    => $keyword,
            'posts'      => $posts,
            'engagement' => (int) ($stats['engagement'] ?? 0),
            'platforms'  => !empty($stats['platforms']) ? explode(',', $stats['platforms']) : [],
            'first_seen' => $stats['first_seen'] ?? null,
            'last_seen'  => $stats['last_seen'] ?? null,
            'prev_posts' => $prevPosts,
            'growth_pct' => pct_change($posts, $prevPosts),
        ];
    }

    /** Posts matched to a category via explicit link or the multilingual dictionary. */
    public static function categoryWhere(int $categoryId, string $scope, array &$args): string
    {
        $args[] = $categoryId;
        $args[] = $categoryId;
        return "($scope) AND (d.category_id = ? OR EXISTS (
            SELECT 1 FROM issue_keywords ik WHERE ik.category_id = ? AND d.content ILIKE '%' || ik.keyword || '%'
        ))";
    }

    public static function categories(array $range, ?string $platform, bool $includeDemo): array
    {
        $categories = db()->query('SELECT * FROM issue_categories ORDER BY sort_order, id')->fetchAll();
        $out = [];
        foreach ($categories as $c) {
            $args = [];
            $scope = self::scope($range, $platform, $includeDemo, $args);
            $where = self::categoryWhere((int) $c['id'], $scope, $args);
            $stmt = db()->prepare(
                "SELECT COUNT(*) AS posts, COALESCE(SUM(COALESCE(d.likes, 0) + COALESCE(d.comments, 0) + COALESCE(d.shares, 0)), 0) AS engagement
                 FROM detected_public_posts d WHERE $where"
            );
            $stmt->execute($args);
            $row = $stmt->fetch();
            $c['posts'] = (int) $row['posts'];
            $c['engagement'] = (int) $row['engagement'];
            $out[] = $c;
        }
        return $out;
    }

    public static function categoryBySlug(string $slug): ?array
    {
        $stmt = db()->prepare('SELECT * FROM issue_categories WHERE slug = ?');
        $stmt->execute([$slug]);
        $c = $stmt->fetch();
        return $c ?: null;
    }

    public static function categoryTerms(int $categoryId): array
    {
        $stmt = db()->prepare('SELECT keyword, language FROM issue_keywords WHERE category_id = ? ORDER BY language, keyword');
        $stmt->execute([$categoryId]);
        $keywords = $stmt->fetchAll();
        $stmt = db()->prepare('SELECT hashtag, language FROM issue_hashtags WHERE category_id = ? ORDER BY language, hashtag');
        $stmt->execute([$categoryId]);
        return ['keywords' => $keywords, 'hashtags' => $stmt->fetchAll()];
    }

    public static function categoryPosts(int $categoryId, array $range, ?string $platform, bool $includeDemo, int $page, int $limit): array
    {
        $args = [];
        $scope = self::scope($range, $platform, $includeDemo, $args);
        $where = self::categoryWhere($categoryId, $scope, $args);

        $count = db()->prepare("SELECT COUNT(*) FROM detected_public_posts d WHERE $where");
        $count->execute($args);
        $total = (int) $count->fetchColumn();

        $offset = ($page - 1) * $limit;
        $stmt = db()->prepare(
            "SELECT d.*, l.name AS leader_name, l.party AS leader_party, k.keyword AS tracked_keyword
             FROM detected_public_posts d
             LEFT JOIN tracked_leaders l ON l.id = d.leader_id
             LEFT JOIN tracked_keywords k ON k.id = d.keyword_id
             WHERE $where
             ORDER BY d.published_at DESC NULLS LAST, d.detected_at DESC
             LIMIT $limit OFFSET $offset"
        );
        $stmt->execute($args);
        return ['items' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit];
    }

    public static function overview(array $range, ?string $platform, bool $includeDemo): array
    {
        $sample = self::sampleSize($range, $platform, $includeDemo);
        $auth = self::authenticitySummary();

        $args = [];
        $scope = self::scope($range, $platform, $includeDemo, $args);

        $dailyStmt = db()->prepare("SELECT d.detected_at::date::text AS day, COUNT(*) AS posts FROM detected_public_posts d WHERE $scope GROUP BY 1 ORDER BY 1");
        $dailyStmt->execute($args);

        $platformStmt = db()->prepare("SELECT d.platform, COUNT(*) AS posts, COALESCE(SUM(COALESCE(d.likes, 0) + COALESCE(d.comments, 0) + COALESCE(d.shares, 0)), 0) AS engagement FROM detected_public_posts d WHERE $scope GROUP BY d.platform ORDER BY posts DESC");
        $platformStmt->execute($args);

        $sentimentStmt = db()->prepare("SELECT d.sentiment, COUNT(*) AS posts FROM detected_public_posts d WHERE $scope GROUP BY d.sentiment");
        $sentimentStmt->execute($args);

        return [
            'period' => [
                'range' => $range['range'], 'from' => $range['from'], 'to' => $range['to'], 'label' => $range['label'],
            ],
            'sample_size' => $sample,
            'data_available' => $sample > 0,
            'authenticity' => $auth,
            'include_demo' => $includeDemo,
            'top_hashtags' => array_slice(self::hashtags($range, $platform, $includeDemo, null, 10), 0, 10),
            'top_keywords' => array_slice(self::keywords($range, $platform, $includeDemo, null, 10), 0, 10),
            'categories' => self::categories($range, $platform, $includeDemo),
            'daily_posts' => $dailyStmt->fetchAll(),
            'platforms' => $platformStmt->fetchAll(),
            'sentiment' => $sentimentStmt->fetchAll(),
        ];
    }

    /**
     * Algorithmic multilingual hashtag generator (no LLM, no live data).
     * Suggestions are combinatorial transforms of the topic + category vocabulary.
     */
    public static function generate(string $topic, ?int $categoryId, string $language, ?int $adminId = null): array
    {
        $topic = trim(preg_replace('/\s+/u', ' ', $topic));
        if ($topic === '' || mb_strlen($topic) > 120) {
            error_response('Topic must be 1–120 characters.', 422);
        }
        if (!in_array($language, ['en', 'ta', 'si'], true)) {
            error_response('Language must be en, ta or si.', 422);
        }

        $category = null;
        if ($categoryId) {
            $stmt = db()->prepare('SELECT * FROM issue_categories WHERE id = ?');
            $stmt->execute([$categoryId]);
            $category = $stmt->fetch() ?: null;
        }

        $words = preg_split('/\s+/u', $topic) ?: [];
        $words = array_values(array_filter($words, static fn($w) => $w !== ''));
        $camel = implode('', array_map(static fn($w) => mb_convert_case($w, MB_CASE_TITLE, 'UTF-8'), $words));
        $lower = mb_strtolower(implode('', $words), 'UTF-8');
        $year = (new DateTimeImmutable('now', new DateTimeZone('Asia/Colombo')))->format('Y');

        $nativeTopic = $topic;
        if ($category) {
            $nativeTopic = match ($language) {
                'ta' => $category['name_ta'],
                'si' => $category['name_si'],
                default => $category['name_en'],
            };
        }
        $nativeCompact = preg_replace('/\s+/u', '', $nativeTopic);

        $candidates = [];
        $add = static function (string $tag, string $reason, int $score) use (&$candidates): void {
            $tag = preg_replace('/[^\p{L}\p{M}\p{N}_]/u', '', $tag);
            if ($tag === '' || mb_strlen($tag) < 3 || mb_strlen($tag) > 60) return;
            $candidates[$tag] = ['hashtag' => '#' . $tag, 'reason' => $reason, 'score' => $score];
        };

        $add($camel, 'Camel-case topic — readable and searchable', 90);
        $add($camel . $year, 'Topic + year — time-bound campaign tag', 85);
        $add('SL' . $camel, 'Sri Lanka prefix — national context', 80);
        $add($lower, 'Lowercase compact form — casual usage', 70);
        $add($camel . 'LK', 'Country-code suffix — common Sri Lankan convention', 75);
        if ($category) {
            $add($nativeCompact, 'Category name in selected language — local-language reach', 82);
            $add($nativeCompact . $year, 'Local-language category + year', 78);
            $add($camel . ucfirst($category['slug']), 'Topic + issue category — thematic grouping', 68);
        }
        if (count($words) >= 2) {
            $add($words[0] . $words[count($words) - 1], 'First + last word — short variant', 60);
        }
        $add($camel . 'Update', 'News/update framing — recurring coverage', 62);
        $add($camel . 'Voice', 'Public-opinion framing — citizen discussion', 62);

        usort($candidates, static fn($a, $b) => $b['score'] <=> $a['score']);
        $suggestions = array_slice(array_values($candidates), 0, 10);

        $stmt = db()->prepare('INSERT INTO ai_generated_hashtags (topic, category_id, language, suggestions, created_by) VALUES (?, ?, ?, ?, ?) RETURNING id, created_at');
        $stmt->execute([$topic, $categoryId, $language, json_encode($suggestions, JSON_UNESCAPED_UNICODE), $adminId]);
        $row = $stmt->fetch();

        return [
            'id' => (int) $row['id'],
            'topic' => $topic,
            'language' => $language,
            'category' => $category,
            'engine' => 'algorithmic',
            'is_live_data' => false,
            'suggestions' => $suggestions,
            'created_at' => $row['created_at'],
        ];
    }

    public static function meetings(?int $categoryId, int $page, int $limit): array
    {
        $where = '1=1';
        $args = [];
        if ($categoryId) {
            $where .= ' AND m.category_id = ?';
            $args[] = $categoryId;
        }
        $count = db()->prepare("SELECT COUNT(*) FROM public_meetings m WHERE $where");
        $count->execute($args);
        $total = (int) $count->fetchColumn();

        $offset = ($page - 1) * $limit;
        $stmt = db()->prepare(
            "SELECT m.*, c.slug AS category_slug, c.name_en AS category_name,
                    (SELECT COUNT(*) FROM meeting_sources ms WHERE ms.meeting_id = m.id) AS source_count
             FROM public_meetings m
             LEFT JOIN issue_categories c ON c.id = m.category_id
             WHERE $where ORDER BY m.meeting_date DESC NULLS LAST, m.id DESC
             LIMIT $limit OFFSET $offset"
        );
        $stmt->execute($args);
        return ['items' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit];
    }
}