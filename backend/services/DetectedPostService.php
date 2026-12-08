<?php
// Detected Posts management: search, stats, review workflow, related content.
// All statistics come from PostgreSQL records — nothing is invented.

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

class DetectedPostService
{
    public const REVIEW_STATUSES = ['new', 'reviewed', 'relevant', 'irrelevant', 'archived', 'verified', 'flagged', 'dismissed'];
    public const DATA_STATUSES = ['live', 'synced', 'demo', 'unavailable'];

    private static function matchSelects(): string
    {
        return "(SELECT COALESCE(json_agg(json_build_object('id', pcm.category_id, 'slug', ic.slug, 'name', ic.name_en) ORDER BY ic.sort_order), '[]')
                 FROM post_category_matches pcm JOIN issue_categories ic ON ic.id = pcm.category_id WHERE pcm.post_id = d.id) AS matched_categories,
                (SELECT COALESCE(json_agg(pkm.keyword_text ORDER BY pkm.keyword_text), '[]')
                 FROM post_keyword_matches pkm WHERE pkm.post_id = d.id) AS matched_keywords,
                (SELECT COALESCE(json_agg(phm.hashtag ORDER BY phm.hashtag), '[]')
                 FROM post_hashtag_matches phm WHERE phm.post_id = d.id) AS matched_hashtags";
    }

    private static function decodeMatches(array $row): array
    {
        foreach (['matched_categories', 'matched_keywords', 'matched_hashtags'] as $key) {
            if (isset($row[$key]) && is_string($row[$key])) $row[$key] = json_decode($row[$key], true) ?: [];
        }
        return $row;
    }

    /** @return array{0:string,1:array} WHERE fragment + args */
    private static function where(array $f): array
    {
        $where = ['1=1'];
        $args = [];
        if (!empty($f['q'])) {
            $where[] = '(d.content ILIKE ? OR EXISTS (SELECT 1 FROM post_keyword_matches pkm WHERE pkm.post_id = d.id AND pkm.keyword_text ILIKE ?)
                         OR EXISTS (SELECT 1 FROM post_hashtag_matches phm WHERE phm.post_id = d.id AND phm.hashtag ILIKE ?))';
            $like = '%' . $f['q'] . '%';
            array_push($args, $like, $like, $like);
        }
        if (!empty($f['platform'])) { $where[] = 'd.platform = ?'; $args[] = $f['platform']; }
        if (!empty($f['category_id'])) {
            $where[] = '(d.category_id = ? OR EXISTS (SELECT 1 FROM post_category_matches pcm WHERE pcm.post_id = d.id AND pcm.category_id = ?))';
            array_push($args, (int) $f['category_id'], (int) $f['category_id']);
        }
        if (!empty($f['language'])) { $where[] = 'd.language = ?'; $args[] = $f['language']; }
        if (!empty($f['district'])) { $where[] = 'd.district = ?'; $args[] = $f['district']; }
        if (!empty($f['province'])) {
            $where[] = 'EXISTS (SELECT 1 FROM districts dt WHERE dt.slug = d.district AND dt.province = ?)';
            $args[] = $f['province'];
        }
        if (!empty($f['status'])) { $where[] = 'd.status = ?'; $args[] = $f['status']; }
        if (!empty($f['data_status'])) { $where[] = 'd.data_status = ?'; $args[] = $f['data_status']; }
        if (!empty($f['leader_id'])) { $where[] = 'd.leader_id = ?'; $args[] = (int) $f['leader_id']; }
        if (!empty($f['hashtag'])) {
            $where[] = 'EXISTS (SELECT 1 FROM post_hashtag_matches phm WHERE phm.post_id = d.id AND phm.hashtag = ?)';
            $args[] = strtolower(ltrim($f['hashtag'], '#'));
        }
        if (!empty($f['keyword_id'])) {
            $where[] = '(d.keyword_id = ? OR EXISTS (SELECT 1 FROM post_keyword_matches pkm WHERE pkm.post_id = d.id AND pkm.keyword_id = ?))';
            array_push($args, (int) $f['keyword_id'], (int) $f['keyword_id']);
        }
        if (!empty($f['date_from'])) { $where[] = 'd.detected_at >= CAST(? AS date)'; $args[] = $f['date_from']; }
        if (!empty($f['date_to'])) { $where[] = "d.detected_at < CAST(? AS date) + INTERVAL '1 day'"; $args[] = $f['date_to']; }
        if (!empty($f['exclude_duplicates'])) { $where[] = 'd.is_duplicate_of IS NULL'; }
        return [implode(' AND ', $where), $args];
    }

    public static function search(array $filters, int $page, int $limit): array
    {
        [$whereSql, $args] = self::where($filters);

        $count = db()->prepare("SELECT COUNT(*) FROM detected_public_posts d WHERE $whereSql");
        $count->execute($args);
        $total = (int) $count->fetchColumn();

        $offset = ($page - 1) * $limit;
        $matches = self::matchSelects();
        $stmt = db()->prepare(
            "SELECT d.*, l.name AS leader_name, l.party AS leader_party, $matches
             FROM detected_public_posts d
             LEFT JOIN tracked_leaders l ON l.id = d.leader_id
             WHERE $whereSql
             ORDER BY d.detected_at DESC, d.id DESC
             LIMIT $limit OFFSET $offset"
        );
        $stmt->execute($args);
        $items = array_map([self::class, 'decodeMatches'], $stmt->fetchAll());
        return ['items' => $items, 'total' => $total, 'page' => $page, 'limit' => $limit];
    }

    public static function stats(array $filters = []): array
    {
        [$whereSql, $args] = self::where($filters);
        $pdo = db();

        $stmt = $pdo->prepare(
            "SELECT COUNT(*) AS total,
                    COUNT(*) FILTER (WHERE d.status = 'new') AS new_count,
                    COUNT(*) FILTER (WHERE d.status = 'reviewed') AS reviewed,
                    COUNT(*) FILTER (WHERE d.status = 'relevant') AS relevant,
                    COUNT(*) FILTER (WHERE d.status = 'irrelevant') AS irrelevant,
                    COUNT(*) FILTER (WHERE d.status = 'archived') AS archived,
                    COUNT(*) FILTER (WHERE d.data_status = 'live') AS live_count,
                    COUNT(*) FILTER (WHERE d.data_status = 'synced') AS synced_count,
                    COUNT(*) FILTER (WHERE d.data_status = 'demo') AS demo_count,
                    COUNT(*) FILTER (WHERE d.is_duplicate_of IS NOT NULL) AS duplicates
             FROM detected_public_posts d WHERE $whereSql"
        );
        $stmt->execute($args);
        $summary = $stmt->fetch();

        $group = static function (string $sql) use ($whereSql, $args, $pdo): array {
            $stmt = $pdo->prepare($sql);
            $stmt->execute($args);
            return $stmt->fetchAll();
        };

        return [
            'summary' => $summary,
            'platforms' => $group("SELECT d.platform, COUNT(*) AS posts FROM detected_public_posts d WHERE $whereSql GROUP BY d.platform ORDER BY posts DESC"),
            'categories' => $group(
                "SELECT ic.id, ic.slug, ic.name_en, COUNT(DISTINCT d.id) AS posts
                 FROM detected_public_posts d
                 JOIN post_category_matches pcm ON pcm.post_id = d.id
                 JOIN issue_categories ic ON ic.id = pcm.category_id
                 WHERE $whereSql GROUP BY ic.id, ic.slug, ic.name_en ORDER BY posts DESC, ic.sort_order"
            ),
            'languages' => $group("SELECT COALESCE(d.language, 'unknown') AS language, COUNT(*) AS posts FROM detected_public_posts d WHERE $whereSql GROUP BY 1 ORDER BY posts DESC"),
            'districts' => $group(
                "SELECT dt.slug, dt.name_en, dt.province, COUNT(d.id) AS posts
                 FROM detected_public_posts d JOIN districts dt ON dt.slug = d.district
                 WHERE $whereSql GROUP BY dt.slug, dt.name_en, dt.province ORDER BY posts DESC"
            ),
            'daily' => $group(
                "SELECT d.detected_at::date::text AS day, COUNT(*) AS posts
                 FROM detected_public_posts d WHERE $whereSql AND d.detected_at >= NOW() - INTERVAL '30 days'
                 GROUP BY 1 ORDER BY 1"
            ),
        ];
    }

    public static function find(int $id): ?array
    {
        $matches = self::matchSelects();
        $stmt = db()->prepare(
            "SELECT d.*, l.name AS leader_name, l.party AS leader_party, sa.account_name AS source_account_name, $matches
             FROM detected_public_posts d
             LEFT JOIN tracked_leaders l ON l.id = d.leader_id
             LEFT JOIN social_accounts sa ON sa.id = d.account_id
             WHERE d.id = ?"
        );
        $stmt->execute([$id]);
        $post = $stmt->fetch();
        if (!$post) return null;
        $post = self::decodeMatches($post);

        $pdo = db();
        $media = $pdo->prepare('SELECT media_type, url, preview_url FROM post_media WHERE post_id = ? ORDER BY id');
        $media->execute([$id]);
        $post['media'] = $media->fetchAll();

        $snapshots = $pdo->prepare('SELECT likes, comments, shares, views, captured_at FROM post_engagement_snapshots WHERE post_id = ? ORDER BY captured_at DESC LIMIT 20');
        $snapshots->execute([$id]);
        $post['engagement_history'] = $snapshots->fetchAll();

        $history = $pdo->prepare('SELECT h.from_status, h.to_status, h.created_at, a.name AS admin_name FROM post_review_history h LEFT JOIN admins a ON a.id = h.admin_id WHERE h.post_id = ? ORDER BY h.created_at DESC, h.id DESC LIMIT 50');
        $history->execute([$id]);
        $post['review_history'] = $history->fetchAll();

        $notes = $pdo->prepare('SELECT n.id, n.note, n.created_at, a.name AS admin_name FROM post_notes n LEFT JOIN admins a ON a.id = n.admin_id WHERE n.post_id = ? ORDER BY n.created_at DESC, n.id DESC');
        $notes->execute([$id]);
        $post['notes'] = $notes->fetchAll();

        $dup = $pdo->prepare('SELECT COUNT(*) FROM detected_public_posts WHERE is_duplicate_of = ?');
        $dup->execute([$id]);
        $post['duplicate_count'] = (int) $dup->fetchColumn();

        return $post;
    }

    /** Posts sharing hashtags, keywords or categories with this post. */
    public static function related(int $id, int $limit = 6): array
    {
        $matches = self::matchSelects();
        $stmt = db()->prepare(
            "SELECT d.*, $matches,
                    (SELECT COUNT(*) FROM post_hashtag_matches a JOIN post_hashtag_matches b ON a.hashtag = b.hashtag AND b.post_id = ? WHERE a.post_id = d.id)
                  + (SELECT COUNT(*) FROM post_keyword_matches a JOIN post_keyword_matches b ON a.keyword_text = b.keyword_text AND b.post_id = ? WHERE a.post_id = d.id)
                  + (SELECT COUNT(*) FROM post_category_matches a JOIN post_category_matches b ON a.category_id = b.category_id AND b.post_id = ? WHERE a.post_id = d.id) AS shared
             FROM detected_public_posts d
             WHERE d.id <> ? AND d.is_duplicate_of IS NULL
             ORDER BY shared DESC, d.detected_at DESC
             LIMIT " . (int) $limit
        );
        $stmt->execute([$id, $id, $id, $id]);
        $rows = array_map([self::class, 'decodeMatches'], $stmt->fetchAll());
        return array_values(array_filter($rows, static fn($r) => (int) $r['shared'] > 0));
    }

    public static function updateStatus(int $id, string $status, int $adminId): array
    {
        if (!in_array($status, self::REVIEW_STATUSES, true)) {
            error_response('Invalid review status.', 422);
        }
        $pdo = db();
        $stmt = $pdo->prepare('SELECT status FROM detected_public_posts WHERE id = ?');
        $stmt->execute([$id]);
        $from = $stmt->fetchColumn();
        if ($from === false) error_response('Post not found', 404);

        $pdo->prepare('UPDATE detected_public_posts SET status = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?')
            ->execute([$status, $adminId, $id]);
        $pdo->prepare('INSERT INTO post_review_history (post_id, admin_id, from_status, to_status) VALUES (?, ?, ?, ?)')
            ->execute([$id, $adminId, $from, $status]);
        return ['id' => $id, 'status' => $status, 'from_status' => $from];
    }

    public static function addNote(int $id, string $note, int $adminId): array
    {
        $exists = db()->prepare('SELECT 1 FROM detected_public_posts WHERE id = ?');
        $exists->execute([$id]);
        if (!$exists->fetchColumn()) error_response('Post not found', 404);

        $stmt = db()->prepare('INSERT INTO post_notes (post_id, admin_id, note) VALUES (?, ?, ?) RETURNING id, note, created_at');
        $stmt->execute([$id, $adminId, $note]);
        $row = $stmt->fetch();
        return ['id' => (int) $row['id'], 'post_id' => $id, 'note' => $row['note'], 'created_at' => $row['created_at']];
    }

    public static function filtersMeta(): array
    {
        $pdo = db();
        return [
            'platforms' => $pdo->query("SELECT DISTINCT platform FROM detected_public_posts ORDER BY platform")->fetchAll(PDO::FETCH_COLUMN),
            'categories' => $pdo->query('SELECT id, slug, name_en, name_ta, name_si FROM issue_categories ORDER BY sort_order')->fetchAll(),
            'languages' => $pdo->query("SELECT DISTINCT language FROM detected_public_posts WHERE language IS NOT NULL ORDER BY language")->fetchAll(PDO::FETCH_COLUMN),
            'districts' => $pdo->query('SELECT slug, name_en, province FROM districts ORDER BY name_en')->fetchAll(),
            'provinces' => $pdo->query('SELECT DISTINCT province FROM districts ORDER BY province')->fetchAll(PDO::FETCH_COLUMN),
            'statuses' => self::REVIEW_STATUSES,
            'data_statuses' => self::DATA_STATUSES,
        ];
    }
}