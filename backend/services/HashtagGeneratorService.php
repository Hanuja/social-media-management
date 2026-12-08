<?php
// Algorithmic hashtag generation (no external LLM key). Relevance is an internal
// recommendation score derived from the user's content — NEVER measured popularity.
// A trend status is attached only when a real collected hashtag matches; every other
// suggestion is "Insufficient Data". Generated tags are never counted in trend stats.

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/date_range.php';
require_once __DIR__ . '/TrendingService.php';

class HashtagGeneratorService
{
    private const STOPWORDS = [
        'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'at', 'by', 'for', 'with', 'about',
        'against', 'between', 'into', 'through', 'during', 'before', 'after', 'above', 'below', 'to', 'from',
        'up', 'down', 'in', 'out', 'on', 'off', 'over', 'under', 'again', 'further', 'once', 'here', 'there',
        'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not',
        'only', 'own', 'same', 'so', 'than', 'too', 'very', 'can', 'will', 'just', 'should', 'now', 'is',
        'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'having', 'do', 'does', 'did',
        'doing', 'of', 'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'what',
        'which', 'who', 'whom', 'whose', 'how', 'why', 'as', 'until', 'while', 'also', 'get', 'got', 'one',
        'two', 'new', 'said', 'say', 'says', 'like', 'would', 'could', 'may', 'might', 'must', 'shall', 'us',
        'our', 'your', 'their', 'his', 'her', 'its', 'my', 'me', 'him', 'them', 'people', 'thing', 'things',
        'today', 'yesterday', 'tomorrow', 'amp', 'via', 'per', 'etc',
        'across', 'along', 'around', 'among', 'upon', 'within', 'without', 'toward', 'towards', 'behind',
        'beside', 'near', 'onto', 'throughout', 'inside', 'outside', 'every', 'either', 'neither', 'whether',
        // Tamil connectives / pronouns (no case, matched verbatim).
        'மற்றும்', 'பற்றிய', 'ஒரு', 'இந்த', 'அந்த', 'வேண்டும்', 'உள்ள', 'உள்ளது', 'ஆகும்', 'என்று', 'என',
        'போன்ற', 'இல்லை', 'அவர்', 'அவர்கள்', 'நான்', 'நீங்கள்', 'இது', 'அது', 'இருந்து', 'மேலும்', 'குறித்து',
        'தொடர்பான', 'பல்வேறு', 'அனைத்து', 'சில', 'பல', 'என்பது', 'தான்',
        // Sinhala connectives / pronouns.
        'සහ', 'යනු', 'මෙම', 'ඒ', 'අවශ්‍යයි', 'වේ', 'නම්', 'ලෙස', 'පිළිබඳ', 'ඔවුන්', 'මම', 'ඔබ', 'ඇත', 'නැත',
        'සඳහා', 'මත', 'හා', 'වැනි', 'බව', 'කරයි', 'කළ', 'යුතුයි', 'හැක', 'සියලු', 'ඇතැම්', 'බොහෝ', 'පිළිබඳව',
        'සම්බන්ධ', 'විවිධ', 'එම', 'මෙය', 'අතර', 'දක්වා', 'වන', 'කරන', 'ලද', 'හෝ', 'යුතු',
    ];

    // Content-target guidance only (not data-collection capability). Length-based heuristic.
    private const PLATFORM_GUIDANCE = [
        'facebook'  => ['max_tags' => 10, 'max_len' => 40, 'note' => 'Facebook supports hashtags; a few focused tags work better than many.'],
        'instagram' => ['max_tags' => 30, 'max_len' => 40, 'note' => 'Instagram allows up to 30 hashtags per post.'],
        'youtube'   => ['max_tags' => 15, 'max_len' => 40, 'note' => 'YouTube surfaces the first few hashtags above the title; keep them relevant.'],
        'tiktok'    => ['max_tags' => 10, 'max_len' => 40, 'note' => 'TikTok captions are short; use a handful of focused hashtags.'],
        'linkedin'  => ['max_tags' => 5,  'max_len' => 40, 'note' => 'LinkedIn recommends a small number of professional hashtags.'],
        'x'         => ['max_tags' => 3,  'max_len' => 24, 'note' => 'X counts hashtags toward the 280-character limit; use very few short tags.'],
    ];

    public static function generate(array $data, int $adminId): array
    {
        $content = trim((string) ($data['content'] ?? ''));
        $title = trim((string) ($data['title'] ?? ''));
        if ($content === '' && $title === '') {
            error_response('Provide content or a title to generate hashtags.', 422);
        }
        if (mb_strlen($content) > 5000) $content = mb_substr($content, 0, 5000);
        if (mb_strlen($title) > 255) $title = mb_substr($title, 0, 255);
        $text = trim($title . ' ' . $content);

        $language = $data['language'] ?? null;
        if (!in_array($language, ['en', 'ta', 'si'], true)) $language = self::detectLanguage($text);
        $platform = $data['platform'] ?? null;
        if (!is_string($platform) || !isset(self::PLATFORM_GUIDANCE[$platform])) $platform = null;
        $maxLen = $platform ? self::PLATFORM_GUIDANCE[$platform]['max_len'] : 40;

        $categories = db()->query('SELECT * FROM issue_categories ORDER BY sort_order, id')->fetchAll();
        $catMap = [];
        foreach ($categories as $c) $catMap[(int) $c['id']] = $c['name_en'];

        $selectedCategoryId = isset($data['category_id']) && $data['category_id'] !== '' ? (int) $data['category_id'] : null;
        $selectedCategory = null;
        if ($selectedCategoryId) foreach ($categories as $c) if ((int) $c['id'] === $selectedCategoryId) $selectedCategory = $c;
        $detectedSector = self::detectSector($text, $categories);
        $sector = $selectedCategory ?: $detectedSector;
        $sectorId = $sector ? (int) $sector['id'] : null;

        $keywords = self::extractKeywords($text);
        $real = self::realHashtagMap();
        $year = (new DateTimeImmutable('now', new DateTimeZone('Asia/Colombo')))->format('Y');

        $candidates = [];
        $add = static function (string $display, string $group, string $reason, int $base, ?string $lang = null, bool $seed = false) use (&$candidates, $real, $sectorId, $catMap, $maxLen): void {
            $tag = self::normalizeTag($display);
            if ($tag === '' || mb_strlen($tag) < 3 || mb_strlen($tag) > 60) return;
            $realItem = $real[$tag] ?? null;
            $relevance = min(100, max(5, $base + ($realItem ? 10 : 0)));
            if (isset($candidates[$tag]) && $candidates[$tag]['relevance'] >= $relevance) return;
            $sid = $realItem['sectors'][0]['id'] ?? $sectorId;
            $trend = $realItem ? $realItem['trend'] : 'insufficient';
            $candidates[$tag] = [
                'hashtag'        => $realItem ? '#' . $tag : '#' . ltrim($display, '#'),
                'tag'            => $tag,
                'language'       => $lang ?: self::detectLanguage($tag),
                'group'          => $group,
                'sector_id'      => $sid ? (int) $sid : null,
                'sector_name'    => $sid ? ($catMap[(int) $sid] ?? null) : null,
                'relevance'      => $relevance,
                'source_type'    => $realItem ? 'real' : ($seed ? 'seed' : 'generated'),
                'trend'          => $trend,
                'posts'          => $realItem ? (int) $realItem['posts'] : null,
                'engagement'     => $realItem ? (int) $realItem['engagement'] : null,
                'reason'         => $reason,
                'char_count'     => mb_strlen($tag),
                'is_trending'    => $realItem && in_array($trend, ['trending', 'rising'], true),
                'platform_compat'=> mb_strlen($tag) <= $maxLen,
            ];
        };

        // 1. Title-derived primary tags.
        if ($title !== '') {
            $tw = self::words($title);
            if ($tw) {
                $camel = self::camel($tw);
                $add($camel, 'primary', 'Camel-case title — readable and searchable', 92);
                $add($camel . $year, 'primary', 'Title + year — time-bound campaign tag', 86);
                $add('SL' . $camel, 'local', 'Sri Lanka prefix — national context', 80);
                $add($camel . 'LK', 'local', 'Country-code suffix — Sri Lankan convention', 78);
            }
        }

        // 2. Keyword-derived tags.
        foreach (array_slice($keywords, 0, 6) as $i => $kw) {
            $w = $kw['keyword'];
            $camelW = self::camel([$w]);
            $add($camelW, $i === 0 ? 'primary' : 'related', 'From your content keyword “' . $w . '”', 88 - $i * 4, $kw['language']);
            $add($camelW . $year, 'related', 'Keyword + year — time-bound variant', 74 - $i * 3, $kw['language']);
        }

        // 3. Main subject compact form (when no title).
        if ($title === '' && count($keywords) >= 1) {
            $subject = array_slice(array_column($keywords, 'keyword'), 0, 2);
            $add(self::camel($subject), 'primary', 'Main subject extracted from your content', 84);
            $add(mb_strtolower(implode('', $subject), 'UTF-8'), 'related', 'Lowercase compact form — casual usage', 66);
        }

        // 4. Sector native-language terms.
        if ($sector) {
            foreach (['en' => $sector['name_en'], 'ta' => $sector['name_ta'], 'si' => $sector['name_si']] as $lang => $name) {
                $compact = preg_replace('/\s+/u', '', (string) $name);
                if ($compact === '') continue;
                $add($compact, 'sector', 'Sector name (' . $lang . ') — local-language reach', 80, $lang);
                $add($compact . $year, 'sector', 'Sector name + year', 72, $lang);
            }
            // 5. Seed monitoring hashtags for this sector (kept separate from real trends).
            $seedStmt = db()->prepare('SELECT hashtag, language FROM issue_hashtags WHERE category_id = ? ORDER BY hashtag LIMIT 12');
            $seedStmt->execute([$sectorId]);
            foreach ($seedStmt->fetchAll() as $s) {
                $add($s['hashtag'], 'sector', 'Seed monitoring term for this sector', 68, $s['language'], true);
            }
        }

        // 6. Local Sri Lankan variants on the main keyword.
        if (!empty($keywords)) {
            $top = self::camel([$keywords[0]['keyword']]);
            $add('SL' . $top, 'local', 'Sri Lanka prefix on the main keyword', 72);
            $add($top . 'SriLanka', 'local', 'Country suffix — local reach', 70);
        }

        // 7. Enrich with REAL collected hashtags related to the content/sector.
        $topWords = array_slice(array_column($keywords, 'keyword'), 0, 6);
        $added = 0;
        foreach ($real as $tag => $item) {
            if ($added >= 8) break;
            if (isset($candidates[$tag])) continue;
            $related = false;
            foreach ($topWords as $w) if ($w !== '' && mb_strpos($tag, $w) !== false) { $related = true; break; }
            if (!$related && $sectorId) foreach ($item['sectors'] ?? [] as $s) if ((int) $s['id'] === $sectorId) { $related = true; break; }
            if (!$related) continue;
            $add('#' . $tag, 'related', 'Real collected hashtag related to your content', 76, $item['language']);
            $added++;
        }

        $suggestions = array_values($candidates);
        usort($suggestions, static fn($a, $b) => $b['relevance'] <=> $a['relevance'] ?: strcmp($a['tag'], $b['tag']));
        $suggestions = array_slice($suggestions, 0, 40);

        $groupCounts = ['primary' => 0, 'related' => 0, 'sector' => 0, 'local' => 0, 'trending' => 0, 'real' => 0, 'generated' => 0, 'seed' => 0];
        foreach ($suggestions as $s) {
            $groupCounts[$s['group']] = ($groupCounts[$s['group']] ?? 0) + 1;
            $groupCounts[$s['source_type']] = ($groupCounts[$s['source_type']] ?? 0) + 1;
            if ($s['is_trending']) $groupCounts['trending']++;
        }

        $topic = $title !== '' ? $title : mb_substr($content, 0, 120);
        $stmt = db()->prepare(
            'INSERT INTO ai_generated_hashtags
                (topic, category_id, language, suggestions, created_by, content, title, platform, keywords, selected, detected_category_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id, created_at'
        );
        $stmt->execute([
            $topic, $selectedCategoryId ?: $sectorId, $language,
            json_encode($suggestions, JSON_UNESCAPED_UNICODE), $adminId,
            $content, $title !== '' ? $title : null, $platform,
            json_encode($keywords, JSON_UNESCAPED_UNICODE), json_encode([]),
            $detectedSector['id'] ?? null,
        ]);
        $row = $stmt->fetch();

        return [
            'id'               => (int) $row['id'],
            'topic'            => $topic,
            'title'            => $title !== '' ? $title : null,
            'content'          => $content,
            'language'         => $language,
            'platform'         => $platform,
            'engine'           => 'algorithmic',
            'is_live_data'     => false,
            'category'         => $selectedCategory,
            'detected_sector'  => $detectedSector,
            'keywords'         => $keywords,
            'suggestions'      => $suggestions,
            'group_counts'     => $groupCounts,
            'platform_guidance'=> $platform ? self::PLATFORM_GUIDANCE[$platform] : null,
            'real_window'      => 'Last 30 days of live collected posts',
            'ranking_note'     => 'Relevance is an internal recommendation score based on your content — not measured popularity. A trend status appears only for hashtags found in real collected posts; everything else is Insufficient Data.',
            'created_at'       => $row['created_at'],
        ];
    }

    public static function history(int $page, int $limit): array
    {
        $offset = ($page - 1) * $limit;
        $total = (int) db()->query('SELECT COUNT(*) FROM ai_generated_hashtags')->fetchColumn();
        $stmt = db()->query(
            "SELECT g.id, g.topic, g.title, g.language, g.platform, g.category_id, g.detected_category_id, g.created_at,
                    c.name_en AS category_name, jsonb_array_length(g.suggestions) AS suggestion_count, a.name AS created_by_name
             FROM ai_generated_hashtags g
             LEFT JOIN issue_categories c ON c.id = g.category_id
             LEFT JOIN admins a ON a.id = g.created_by
             ORDER BY g.id DESC LIMIT $limit OFFSET $offset"
        );
        return ['items' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit];
    }

    public static function historyItem(int $id): array
    {
        $stmt = db()->prepare(
            'SELECT g.*, c.name_en AS category_name, c.slug AS category_slug, a.name AS created_by_name
             FROM ai_generated_hashtags g
             LEFT JOIN issue_categories c ON c.id = g.category_id
             LEFT JOIN admins a ON a.id = g.created_by WHERE g.id = ?'
        );
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) error_response('Generation not found.', 404);
        $row['suggestions'] = json_decode($row['suggestions'] ?? '[]', true) ?: [];
        $row['keywords'] = json_decode($row['keywords'] ?? '[]', true) ?: [];
        $row['selected'] = json_decode($row['selected'] ?? '[]', true) ?: [];
        $row['is_live_data'] = false;
        $row['engine'] = 'algorithmic';
        return $row;
    }

    public static function deleteHistory(int $id, array $admin): void
    {
        $stmt = db()->prepare('SELECT created_by FROM ai_generated_hashtags WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) error_response('Generation not found.', 404);
        $isOwner = (int) $row['created_by'] === (int) $admin['id'];
        if (!$isOwner && !in_array($admin['role'], ['super_admin', 'admin'], true)) {
            error_response('You can only delete your own generations.', 403);
        }
        db()->prepare('DELETE FROM ai_generated_hashtags WHERE id = ?')->execute([$id]);
    }

    public static function saveCollection(string $name, ?int $generationId, array $items, int $adminId): array
    {
        $name = trim($name);
        if ($name === '' || mb_strlen($name) > 160) error_response('Collection name must be 1–160 characters.', 422);
        $clean = [];
        foreach ($items as $it) {
            $tag = self::normalizeTag((string) ($it['hashtag'] ?? ''));
            if ($tag === '' || mb_strlen($tag) > 180) continue;
            $source = in_array($it['source_type'] ?? 'generated', ['real', 'generated', 'seed'], true) ? $it['source_type'] : 'generated';
            $lang = in_array($it['language'] ?? null, ['en', 'ta', 'si'], true) ? $it['language'] : self::detectLanguage($tag);
            $clean[$tag] = ['hashtag' => $tag, 'language' => $lang, 'source_type' => $source];
        }
        if (!$clean) error_response('Select at least one valid hashtag to save.', 422);

        $stmt = db()->prepare('INSERT INTO hashtag_saved_collections (name, generation_id, created_by) VALUES (?, ?, ?) RETURNING id, created_at');
        $stmt->execute([$name, $generationId, $adminId]);
        $col = $stmt->fetch();
        $cid = (int) $col['id'];
        $ins = db()->prepare('INSERT INTO hashtag_saved_collection_items (collection_id, hashtag, language, source_type) VALUES (?, ?, ?, ?) ON CONFLICT (collection_id, hashtag) DO NOTHING');
        foreach ($clean as $c) $ins->execute([$cid, $c['hashtag'], $c['language'], $c['source_type']]);
        return self::collectionItem($cid);
    }

    public static function collections(): array
    {
        $rows = db()->query(
            'SELECT c.id, c.name, c.generation_id, c.created_at, a.name AS created_by_name,
                    (SELECT COUNT(*) FROM hashtag_saved_collection_items i WHERE i.collection_id = c.id) AS item_count
             FROM hashtag_saved_collections c LEFT JOIN admins a ON a.id = c.created_by ORDER BY c.id DESC'
        )->fetchAll();
        foreach ($rows as &$r) $r['items'] = self::collectionTags((int) $r['id']);
        return ['collections' => $rows];
    }

    public static function deleteCollection(int $id, array $admin): void
    {
        $stmt = db()->prepare('SELECT created_by FROM hashtag_saved_collections WHERE id = ?');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) error_response('Collection not found.', 404);
        if ((int) $row['created_by'] !== (int) $admin['id'] && !in_array($admin['role'], ['super_admin', 'admin'], true)) {
            error_response('You can only delete your own collections.', 403);
        }
        db()->prepare('DELETE FROM hashtag_saved_collections WHERE id = ?')->execute([$id]);
    }

    public static function copyCollection(int $id): array
    {
        $stmt = db()->prepare('SELECT name FROM hashtag_saved_collections WHERE id = ?');
        $stmt->execute([$id]);
        $name = $stmt->fetchColumn();
        if ($name === false) error_response('Collection not found.', 404);
        $tags = self::collectionTags($id);
        $text = implode(' ', array_map(static fn($t) => '#' . $t['hashtag'], $tags));
        $csv = "hashtag,language,source_type\n";
        foreach ($tags as $t) $csv .= '"' . $t['hashtag'] . '",' . $t['language'] . ',' . $t['source_type'] . "\n";
        return ['name' => $name, 'text' => $text, 'csv' => $csv, 'items' => $tags];
    }

    public static function sectors(): array
    {
        return ['sectors' => db()->query('SELECT id, slug, name_en, name_ta, name_si FROM issue_categories ORDER BY sort_order, id')->fetchAll()];
    }

    public static function platforms(): array
    {
        $out = [];
        foreach (self::PLATFORM_GUIDANCE as $p => $g) $out[] = ['platform' => $p, 'max_tags' => $g['max_tags'], 'note' => $g['note']];
        return ['platforms' => $out];
    }

    public static function languages(): array
    {
        return ['languages' => [
            ['code' => 'en', 'label' => 'English'],
            ['code' => 'ta', 'label' => 'Tamil (தமிழ்)'],
            ['code' => 'si', 'label' => 'Sinhala (සිංහල)'],
        ]];
    }

    // ---------- internals ----------

    private static function collectionTags(int $cid): array
    {
        $stmt = db()->prepare('SELECT hashtag, language, source_type FROM hashtag_saved_collection_items WHERE collection_id = ? ORDER BY hashtag');
        $stmt->execute([$cid]);
        return $stmt->fetchAll();
    }

    private static function collectionItem(int $cid): array
    {
        $stmt = db()->prepare('SELECT id, name, generation_id, created_at FROM hashtag_saved_collections WHERE id = ?');
        $stmt->execute([$cid]);
        $row = $stmt->fetch();
        $row['items'] = self::collectionTags($cid);
        return $row;
    }

    private static function realHashtagMap(): array
    {
        $items = TrendingService::hashtags(resolve_date_range('30d'), null, false, null, 200);
        $map = [];
        foreach ($items as $it) $map[$it['hashtag']] = $it;
        return $map;
    }

    private static function detectLanguage(string $text): string
    {
        $ta = preg_match_all('/[\x{0B80}-\x{0BFF}]/u', $text);
        $si = preg_match_all('/[\x{0D80}-\x{0DFF}]/u', $text);
        if ($ta === 0 && $si === 0) return 'en';
        return $ta >= $si ? 'ta' : 'si';
    }

    private static function words(string $text): array
    {
        preg_match_all('/[\p{L}\p{N}][\p{L}\p{M}\p{N}_]*/u', $text, $m);
        return array_values(array_filter($m[0] ?? [], static fn($w) => mb_strlen($w) >= 2));
    }

    private static function extractKeywords(string $text): array
    {
        $lower = mb_strtolower($text, 'UTF-8');
        $words = self::words($lower);
        $stop = array_flip(self::STOPWORDS);
        $freq = [];
        foreach ($words as $w) {
            if (mb_strlen($w) < 3 || isset($stop[$w]) || preg_match('/^\d+$/u', $w)) continue;
            $freq[$w] = ($freq[$w] ?? 0) + 1;
        }
        arsort($freq);
        $out = [];
        foreach (array_slice($freq, 0, 10, true) as $w => $f) {
            $out[] = ['keyword' => $w, 'frequency' => $f, 'language' => self::detectLanguage($w)];
        }
        return $out;
    }

    private static function detectSector(string $text, array $categories): ?array
    {
        $lower = mb_strtolower($text, 'UTF-8');
        $kw = db()->query('SELECT category_id, keyword FROM issue_keywords')->fetchAll();
        $byCat = [];
        foreach ($kw as $k) $byCat[(int) $k['category_id']][] = mb_strtolower($k['keyword'], 'UTF-8');
        $best = null; $bestScore = 0; $bestMatches = [];
        foreach ($categories as $c) {
            $score = 0; $matches = [];
            foreach ($byCat[(int) $c['id']] ?? [] as $term) {
                if ($term !== '' && mb_strpos($lower, $term) !== false) {
                    $score += mb_strlen($term) >= 6 ? 2 : 1;
                    $matches[] = $term;
                }
            }
            if ($score > $bestScore) { $bestScore = $score; $best = $c; $bestMatches = $matches; }
        }
        if (!$best) return null;
        $best['matched_keywords'] = array_values(array_unique($bestMatches));
        $best['match_score'] = $bestScore;
        return $best;
    }

    private static function normalizeTag(string $tag): string
    {
        $tag = mb_strtolower(ltrim(trim($tag), '#'), 'UTF-8');
        return preg_replace('/[^\p{L}\p{M}\p{N}_]/u', '', $tag);
    }

    private static function camel(array $words): string
    {
        return implode('', array_map(static fn($w) => mb_convert_case($w, MB_CASE_TITLE, 'UTF-8'), $words));
    }
}