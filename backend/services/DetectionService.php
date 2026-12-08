<?php
// Automatic post detection: collects posts from connected live accounts via official
// platform APIs, matches monitored keywords/hashtags, classifies issue categories and
// languages, deduplicates, and preserves original post IDs/URLs and collection times.
// Only data the connected token is permitted to read is stored. Unavailable metrics
// stay NULL; nothing is fabricated.

declare(strict_types=1);

require_once __DIR__ . '/SocialApiService.php';
require_once __DIR__ . '/MonitoringService.php';
require_once __DIR__ . '/../helpers/settings.php';

final class DetectionException extends RuntimeException
{
}

final class DetectionService
{
    private const SUPPORTED = ['facebook', 'instagram', 'youtube'];

    /**
     * Run one detection pass across connected live accounts within a time budget.
     * Scheduled runs honour the monitoring configuration (enabled flag + platform selection);
     * manual runs always execute so admins can sync on demand.
     */
    public static function run(?int $adminId = null, float $budgetSeconds = 25.0, bool $scheduled = false): array
    {
        if ($scheduled && setting_get('monitoring_enabled', '1') !== '1') {
            return ['accounts_checked' => 0, 'posts_found' => 0, 'posts_new' => 0, 'posts_updated' => 0,
                'jobs' => [], 'skipped' => 'Scheduled monitoring is stopped. Start it from the Hashtag Explorer monitoring panel.'];
        }
        $allowedPlatforms = $scheduled ? setting_json('monitoring_platforms', self::SUPPORTED) : null;
        $deadline = microtime(true) + max(5.0, $budgetSeconds);
        $accounts = db()->query("SELECT id, platform, platform_account_id, account_name, scopes, access_token_encrypted
            FROM social_accounts
            WHERE NOT is_demo AND status = 'connected' AND platform_account_id IS NOT NULL
              AND access_token_encrypted IS NOT NULL AND (token_expires_at IS NULL OR token_expires_at > NOW())
            ORDER BY id")->fetchAll();
        $dictionary = self::dictionary();
        $summary = ['accounts_checked' => 0, 'posts_found' => 0, 'posts_new' => 0, 'posts_updated' => 0, 'jobs' => []];
        foreach ($accounts as $account) {
            $platform = $account['platform'];
            if ($allowedPlatforms !== null && !in_array($platform, $allowedPlatforms, true)) {
                continue;
            }
            if (!in_array($platform, self::SUPPORTED, true)) {
                $message = $platform === 'x'
                    ? 'X detection requires an X API subscription with search/read access. No X API connection is configured.'
                    : 'Automatic detection is not available for ' . $platform . ' with the current API permissions.';
                $summary['jobs'][] = self::job($platform, 'skipped', 0, 0, 0, $message, $adminId);
                continue;
            }
            if (microtime(true) >= $deadline) {
                $summary['jobs'][] = self::job($platform, 'skipped', 0, 0, 0,
                    'Time budget reached. Run detection again to continue.', $adminId);
                continue;
            }
            $summary['accounts_checked']++;
            try {
                $result = match ($platform) {
                    'facebook' => self::collectFacebook($account, $dictionary),
                    'instagram' => self::collectInstagram($account, $dictionary),
                    default => self::collectYouTube($account, $dictionary),
                };
                $summary['posts_found'] += $result['found'];
                $summary['posts_new'] += $result['new'];
                $summary['posts_updated'] += $result['updated'];
                self::logSync((int) $account['id'], $platform, 'success', $result['new'] + $result['updated'], null);
                $summary['jobs'][] = self::job($platform, 'success', $result['found'], $result['new'], $result['updated'],
                    $account['account_name'] . ': ' . $result['found'] . ' posts checked, ' . $result['new'] . ' new, ' . $result['updated'] . ' updated.', $adminId);
            } catch (DetectionException $error) {
                if ($error->getCode() === 409) {
                    db()->prepare("UPDATE social_accounts SET status = 'expired', updated_at = NOW() WHERE id = ?")->execute([$account['id']]);
                }
                self::logSync((int) $account['id'], $platform, 'failed', 0, $error->getMessage());
                $summary['jobs'][] = self::job($platform, $error->getCode() === 429 ? 'rate_limited' : 'failed', 0, 0, 0,
                    $account['account_name'] . ': ' . $error->getMessage(), $adminId);
                if ($error->getCode() === 429) break;
            }
        }
        if (!$accounts) {
            $summary['jobs'][] = self::job('facebook', 'skipped', 0, 0, 0,
                'No live connected accounts. Connect a Facebook Page, Instagram professional account or YouTube channel to start detection.', $adminId);
        }
        self::snapshotToday();
        if ($summary['posts_new'] > 0 || $summary['posts_updated'] > 0) {
            setting_set('monitoring_last_success_at', gmdate('c'));
        }
        return $summary;
    }

    /** Collect recent media from a connected Instagram professional account (Instagram Graph API). */
    private static function collectInstagram(array $account, array $dictionary): array
    {
        $token = self::token($account);
        $data = self::request('https://graph.instagram.com/' . self::graphVersion() . '/me/media', [
            'fields' => 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count,username',
            'limit' => 25,
        ], $token);
        $found = 0; $new = 0; $updated = 0;
        foreach ($data['data'] ?? [] as $row) {
            $content = trim((string) ($row['caption'] ?? ''));
            if ($content === '' || !is_string($row['id'] ?? null)) continue;
            $found++;
            $media = [];
            $type = $row['media_type'] ?? 'IMAGE';
            $src = $type === 'VIDEO' ? ($row['thumbnail_url'] ?? null) : ($row['media_url'] ?? null);
            if (is_string($src) && str_starts_with($src, 'https://')) {
                $media[] = ['type' => $type === 'VIDEO' ? 'video' : 'image', 'url' => $src, 'preview' => $src];
            }
            [$isNew, $saved] = self::savePost('instagram', $account, [
                'external_id' => $row['id'],
                'content' => $content,
                'url' => is_string($row['permalink'] ?? null) ? $row['permalink'] : null,
                'author' => $row['username'] ?? $account['account_name'],
                'handle' => $row['username'] ?? null,
                'published_at' => $row['timestamp'] ?? null,
                'likes' => self::count($row['like_count'] ?? null),
                'comments' => self::count($row['comments_count'] ?? null),
                'shares' => null,
                'views' => null,
                'media' => $media,
            ], $dictionary);
            if ($saved) $isNew ? $new++ : $updated++;
        }
        return ['found' => $found, 'new' => $new, 'updated' => $updated];
    }

    /** Collect recent posts from a connected Facebook Page (Graph API). */
    private static function collectFacebook(array $account, array $dictionary): array
    {
        $token = self::token($account);
        $data = self::request('https://graph.facebook.com/' . self::graphVersion() . '/' . rawurlencode($account['platform_account_id']) . '/posts', [
            'fields' => 'id,message,created_time,permalink_url,from{name},shares,comments.summary(true).limit(0),likes.summary(true).limit(0),attachments{media_type,media,url}',
            'limit' => 25,
        ], $token);
        $found = 0; $new = 0; $updated = 0;
        foreach ($data['data'] ?? [] as $row) {
            $content = trim((string) ($row['message'] ?? ''));
            if ($content === '' || !is_string($row['id'] ?? null)) continue;
            $found++;
            $media = [];
            foreach ($row['attachments']['data'] ?? [] as $attachment) {
                $src = $attachment['media']['image']['src'] ?? null;
                if (is_string($src) && str_starts_with($src, 'https://')) {
                    $type = ($attachment['media_type'] ?? '') === 'video' ? 'video' : 'image';
                    $media[] = ['type' => $type, 'url' => $src, 'preview' => $src];
                }
            }
            [$isNew, $saved] = self::savePost('facebook', $account, [
                'external_id' => $row['id'],
                'content' => $content,
                'url' => is_string($row['permalink_url'] ?? null) ? $row['permalink_url'] : null,
                'author' => $row['from']['name'] ?? $account['account_name'],
                'handle' => null,
                'published_at' => $row['created_time'] ?? null,
                'likes' => self::count($row['likes']['summary']['total_count'] ?? null),
                'comments' => self::count($row['comments']['summary']['total_count'] ?? null),
                'shares' => self::count($row['shares']['count'] ?? null),
                'views' => null,
                'media' => $media,
            ], $dictionary);
            if ($saved) $isNew ? $new++ : $updated++;
        }
        return ['found' => $found, 'new' => $new, 'updated' => $updated];
    }

    /** Collect recent uploads from a connected YouTube channel (Data API v3, OAuth). */
    private static function collectYouTube(array $account, array $dictionary): array
    {
        if (!str_contains($account['scopes'] ?? '', 'youtube')) {
            throw new DetectionException('The connected YouTube account did not grant read permission. Reconnect with the YouTube read scope.', 422);
        }
        $token = self::token($account);
        $data = self::request('https://www.googleapis.com/youtube/v3/activities', [
            'part' => 'snippet,contentDetails',
            'channelId' => $account['platform_account_id'],
            'maxResults' => 25,
        ], $token);
        $uploads = [];
        foreach ($data['items'] ?? [] as $item) {
            if (($item['snippet']['type'] ?? '') !== 'upload') continue;
            $videoId = $item['contentDetails']['upload']['videoId'] ?? null;
            if (is_string($videoId) && $videoId !== '') $uploads[$videoId] = $item;
        }
        if (!$uploads) return ['found' => 0, 'new' => 0, 'updated' => 0];
        $stats = self::request('https://www.googleapis.com/youtube/v3/videos', [
            'part' => 'statistics,snippet',
            'id' => implode(',', array_keys($uploads)),
        ], $token);
        $byId = [];
        foreach ($stats['items'] ?? [] as $video) $byId[$video['id']] = $video;
        $found = 0; $new = 0; $updated = 0;
        foreach ($uploads as $videoId => $item) {
            $video = $byId[$videoId] ?? [];
            $title = trim((string) ($video['snippet']['title'] ?? $item['snippet']['title'] ?? ''));
            $description = trim((string) ($video['snippet']['description'] ?? $item['snippet']['description'] ?? ''));
            $content = trim($title . "\n" . $description);
            if ($content === '') continue;
            $found++;
            $thumb = $video['snippet']['thumbnails']['medium']['url'] ?? $item['snippet']['thumbnails']['medium']['url'] ?? null;
            [$isNew, $saved] = self::savePost('youtube', $account, [
                'external_id' => $videoId,
                'content' => $content,
                'url' => 'https://www.youtube.com/watch?v=' . rawurlencode($videoId),
                'author' => $video['snippet']['channelTitle'] ?? $item['snippet']['channelTitle'] ?? $account['account_name'],
                'handle' => null,
                'published_at' => $video['snippet']['publishedAt'] ?? $item['snippet']['publishedAt'] ?? null,
                'likes' => self::count($video['statistics']['likeCount'] ?? null),
                'comments' => self::count($video['statistics']['commentCount'] ?? null),
                'shares' => null,
                'views' => self::count($video['statistics']['viewCount'] ?? null),
                'media' => is_string($thumb) && str_starts_with($thumb, 'https://') ? [['type' => 'image', 'url' => $thumb, 'preview' => $thumb]] : [],
            ], $dictionary);
            if ($saved) $isNew ? $new++ : $updated++;
        }
        return ['found' => $found, 'new' => $new, 'updated' => $updated];
    }

    /**
     * Match, classify and upsert one collected post. Returns [isNew, wasSaved].
     * Posts without any monitored keyword/hashtag match are not stored.
     */
    private static function savePost(string $platform, array $account, array $post, array $dictionary): array
    {
        $content = $post['content'];
        $tracked = [];
        foreach ($dictionary['tracked'] as $keyword) {
            if (mb_stripos($content, $keyword['keyword']) !== false) $tracked[] = $keyword;
        }
        $issue = [];
        $categories = [];
        foreach ($dictionary['issue'] as $term) {
            if (mb_stripos($content, $term['keyword']) !== false) {
                $issue[] = $term;
                $categories[$term['category_id']] = true;
            }
        }
        $hashtags = self::hashtags($content);
        $dictionaryTags = [];
        foreach ($dictionary['hashtags'] as $tag) {
            if (in_array(mb_strtolower($tag['hashtag']), $hashtags, true)) {
                $dictionaryTags[] = $tag;
                $categories[$tag['category_id']] = true;
            }
        }
        foreach ($tracked as $keyword) {
            if ($keyword['category_id'] !== null) $categories[$keyword['category_id']] = true;
        }
        if (!$tracked && !$issue && !$dictionaryTags) return [false, false];

        $pdo = db();
        $existing = $pdo->prepare("SELECT id FROM detected_public_posts
            WHERE platform = ? AND external_post_id = ? AND data_status <> 'demo' LIMIT 1");
        $existing->execute([$platform, $post['external_id']]);
        $id = $existing->fetchColumn();
        $isNew = $id === false;
        $language = self::detectLanguage($content);
        $primaryCategory = $categories ? (int) array_key_first($categories) : null;

        if ($isNew) {
            $duplicateOf = null;
            $dup = $pdo->prepare("SELECT id FROM detected_public_posts
                WHERE data_status <> 'demo' AND platform <> ? AND content = ? AND COALESCE(author_name, '') = ?
                ORDER BY id LIMIT 1");
            $dup->execute([$platform, $content, (string) $post['author']]);
            $other = $dup->fetchColumn();
            if ($other !== false) $duplicateOf = (int) $other;
            $insert = $pdo->prepare('INSERT INTO detected_public_posts
                (leader_id, keyword_id, platform, author_name, author_handle, content, post_url, sentiment, status,
                 likes, comments, shares, impressions, published_at, detected_at, category_id, data_status,
                 external_post_id, source_name, language, account_id, is_duplicate_of)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, \'new\', ?, ?, ?, ?, ?, NOW(), ?, \'live\', ?, ?, ?, ?, ?)
                RETURNING id');
            $insert->execute([
                $tracked[0]['leader_id'] ?? null, $tracked[0]['id'] ?? null, $platform,
                mb_substr((string) $post['author'], 0, 255), $post['handle'], $content, $post['url'],
                MonitoringService::classifySentiment($content),
                $post['likes'], $post['comments'], $post['shares'], $post['views'],
                self::timestamp($post['published_at']), $primaryCategory,
                mb_substr($post['external_id'], 0, 190), mb_substr((string) $account['account_name'], 0, 160),
                $language, (int) $account['id'], $duplicateOf,
            ]);
            $id = (int) $insert->fetchColumn();
        } else {
            $id = (int) $id;
            $pdo->prepare('UPDATE detected_public_posts SET likes = ?, comments = ?, shares = ?, impressions = ?,
                post_url = COALESCE(?, post_url), updated_at = NOW() WHERE id = ?')
                ->execute([$post['likes'], $post['comments'], $post['shares'], $post['views'], $post['url'], $id]);
        }

        $keywordMatch = $pdo->prepare('INSERT INTO post_keyword_matches (post_id, keyword_id, keyword_text, language)
            VALUES (?, ?, ?, ?) ON CONFLICT (post_id, keyword_text) DO NOTHING');
        foreach ($tracked as $keyword) {
            $keywordMatch->execute([$id, $keyword['id'], $keyword['keyword'], self::detectLanguage($keyword['keyword'])]);
        }
        foreach ($issue as $term) {
            $keywordMatch->execute([$id, null, $term['keyword'], $term['language']]);
        }
        $tagMatch = $pdo->prepare('INSERT INTO post_hashtag_matches (post_id, hashtag) VALUES (?, ?)
            ON CONFLICT (post_id, hashtag) DO NOTHING');
        foreach ($hashtags as $tag) $tagMatch->execute([$id, $tag]);
        $categoryMatch = $pdo->prepare('INSERT INTO post_category_matches (post_id, category_id, matched_via)
            VALUES (?, ?, ?) ON CONFLICT (post_id, category_id) DO NOTHING');
        foreach (array_keys($categories) as $categoryId) $categoryMatch->execute([$id, $categoryId, 'keyword']);
        $mediaInsert = $pdo->prepare('INSERT INTO post_media (post_id, media_type, url, preview_url)
            VALUES (?, ?, ?, ?) ON CONFLICT (post_id, url) DO NOTHING');
        foreach ($post['media'] as $media) $mediaInsert->execute([$id, $media['type'], $media['url'], $media['preview']]);
        $pdo->prepare('INSERT INTO post_engagement_snapshots (post_id, likes, comments, shares, views)
            VALUES (?, ?, ?, ?, ?)')->execute([$id, $post['likes'], $post['comments'], $post['shares'], $post['views']]);
        return [$isNew, true];
    }

    /** Persist today's real hashtag usage + refresh automatic sector links after each pass. */
    private static function snapshotToday(): void
    {
        $pdo = db();
        foreach ([false, true] as $includeDemo) {
            $scope = $includeDemo ? '' : "AND d.data_status <> 'demo'";
            $stmt = $pdo->query(
                "SELECT hm.hashtag, COUNT(DISTINCT hm.post_id) AS posts,
                        COALESCE(SUM(COALESCE(d.likes, 0) + COALESCE(d.comments, 0) + COALESCE(d.shares, 0)), 0) AS engagement
                 FROM post_hashtag_matches hm JOIN detected_public_posts d ON d.id = hm.post_id
                 WHERE d.detected_at::date = CURRENT_DATE $scope
                 GROUP BY hm.hashtag"
            );
            $upsert = $pdo->prepare(
                'INSERT INTO hashtag_trend_snapshots (snapshot_day, hashtag, platform, posts, engagement, sample_size, include_demo)
                 VALUES (CURRENT_DATE, ?, \'all\', ?, ?, ?, ?)
                 ON CONFLICT (snapshot_day, hashtag, platform, include_demo)
                 DO UPDATE SET posts = EXCLUDED.posts, engagement = EXCLUDED.engagement, sample_size = EXCLUDED.sample_size'
            );
            foreach ($stmt->fetchAll() as $row) {
                $upsert->execute([$row['hashtag'], (int) $row['posts'], (int) $row['engagement'], (int) $row['posts'], $includeDemo ? 'true' : 'false']);
            }
        }
        $pdo->exec(
            "INSERT INTO hashtag_sector_matches (hashtag, category_id, matched_via, posts)
             SELECT src.hashtag, src.category_id, 'auto', COUNT(DISTINCT src.post_id)
             FROM (
                 SELECT hm.hashtag, cm.category_id, hm.post_id
                 FROM post_hashtag_matches hm JOIN post_category_matches cm ON cm.post_id = hm.post_id
                 UNION ALL
                 SELECT hm.hashtag, d.category_id, hm.post_id
                 FROM post_hashtag_matches hm JOIN detected_public_posts d ON d.id = hm.post_id
                 WHERE d.category_id IS NOT NULL
             ) src
             GROUP BY src.hashtag, src.category_id
             ON CONFLICT (hashtag, category_id)
             DO UPDATE SET posts = EXCLUDED.posts, updated_at = NOW()
             WHERE hashtag_sector_matches.matched_via = 'auto'"
        );
    }

    /** Monitored terms loaded once per pass. */
    private static function dictionary(): array
    {
        return [
            'tracked' => db()->query('SELECT id, keyword, leader_id, category_id FROM tracked_keywords WHERE is_active = TRUE')->fetchAll(),
            'issue' => db()->query('SELECT keyword, language, category_id FROM issue_keywords')->fetchAll(),
            'hashtags' => db()->query('SELECT hashtag, category_id FROM issue_hashtags')->fetchAll(),
        ];
    }

    /** Unicode-safe hashtag extraction (Tamil/Sinhala combining marks preserved). */
    private static function hashtags(string $content): array
    {
        preg_match_all('/#([\p{L}\p{M}\p{N}_]+)/u', $content, $matches);
        return array_values(array_unique(array_map(static fn($tag) => mb_strtolower($tag), $matches[1] ?? [])));
    }

    private static function detectLanguage(string $text): ?string
    {
        if (preg_match('/[\x{0B80}-\x{0BFF}]/u', $text)) return 'ta';
        if (preg_match('/[\x{0D80}-\x{0DFF}]/u', $text)) return 'si';
        if (preg_match('/[A-Za-z]/', $text)) return 'en';
        return null;
    }

    private static function count(mixed $value): ?int
    {
        if (is_int($value)) return $value;
        if (is_string($value) && preg_match('/^\d+$/D', $value) && strlen($value) <= 18) return (int) $value;
        return null;
    }

    private static function timestamp(mixed $value): ?string
    {
        if (!is_string($value) || $value === '') return null;
        $time = strtotime($value);
        return $time === false ? null : gmdate('c', $time);
    }

    private static function token(array $account): string
    {
        $token = SocialApiService::decryptToken($account['access_token_encrypted']);
        if (!$token) throw new DetectionException('Stored authorization is no longer usable. Reconnect the account.', 409);
        return $token;
    }

    private static function graphVersion(): string
    {
        return getenv('META_GRAPH_VERSION') ?: 'v23.0';
    }

    private static function request(string $url, array $query, string $bearer): array
    {
        $curl = curl_init($url . '?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986));
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT_MS => 4000,
            CURLOPT_TIMEOUT_MS => 12000,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_HTTPHEADER => ['Accept: application/json', 'Authorization: Bearer ' . $bearer],
        ]);
        if ($ca = getenv('SOCIAL_OAUTH_CA_BUNDLE')) curl_setopt($curl, CURLOPT_CAINFO, $ca);
        $raw = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        curl_close($curl);
        $data = is_string($raw) ? json_decode($raw, true, 512, JSON_BIGINT_AS_STRING) : null;
        if ($status === 429) throw new DetectionException('The platform rate-limited detection. Try again later.', 429);
        $error = $data['error'] ?? null;
        $code = is_array($error) ? (string) ($error['code'] ?? '') : (string) $error;
        $reason = is_array($error) ? ($error['errors'][0]['reason'] ?? null) : null;
        if (in_array($reason ?? $code, ['quotaExceeded', 'rateLimitExceeded', '4', '17', '32', '613'], true)) {
            throw new DetectionException('The platform rate-limited detection. Try again later.', 429);
        }
        if ($status === 403 || in_array($code, ['scope_not_authorized', 'insufficient_scope', '200', '10'], true)) {
            throw new DetectionException('The connected account does not have permission to read these posts. Check the platform app permissions.', 422);
        }
        if ($status === 401 || in_array($code, ['190', 'invalid_grant', 'access_token_invalid', 'invalid_token', 'token_expired'], true)) {
            throw new DetectionException('The platform rejected this authorization. Reconnect the account.', 409);
        }
        if ($status < 200 || $status >= 300 || !is_array($data) || ($code !== '' && $code !== 'ok')) {
            throw new DetectionException('The platform request failed. Check the platform app settings or try again later.', 502);
        }
        return $data;
    }

    private static function logSync(int $accountId, string $platform, string $status, int $records, ?string $error): void
    {
        db()->prepare('INSERT INTO sync_logs (account_id, platform, status, records_synced, error_message, finished_at)
            VALUES (?, ?, ?, ?, ?, NOW())')->execute([$accountId, $platform, $status, $records, $error]);
    }

    private static function job(string $platform, string $status, int $found, int $new, int $updated, string $message, ?int $adminId): array
    {
        $stmt = db()->prepare('INSERT INTO monitoring_jobs (platform, status, posts_found, posts_new, posts_updated, message, triggered_by, finished_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, NOW()) RETURNING id, started_at, finished_at');
        $stmt->execute([$platform, $status, $found, $new, $updated, $message, $adminId]);
        $row = $stmt->fetch();
        return ['id' => (int) $row['id'], 'platform' => $platform, 'status' => $status,
            'posts_found' => $found, 'posts_new' => $new, 'posts_updated' => $updated, 'message' => $message,
            'started_at' => $row['started_at'], 'finished_at' => $row['finished_at']];
    }
}