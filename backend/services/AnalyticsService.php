<?php
// Aggregates real PostgreSQL analytics across Facebook, Instagram, YouTube, LinkedIn & TikTok.
// Respects platform capabilities: unavailable metrics stay null (never fabricated as zero).

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/date_range.php';
require_once __DIR__ . '/../models/DetectedPost.php';
require_once __DIR__ . '/../models/Post.php';
require_once __DIR__ . '/../models/SocialAccount.php';

class AnalyticsService
{
    public const PLATFORMS = ['facebook', 'instagram', 'youtube', 'linkedin', 'tiktok'];

    public static function requestedPlatform(): ?string
    {
        $platform = input('platform');
        if ($platform === null || $platform === '') return null;
        if (!in_array($platform, self::PLATFORMS, true)) error_response('Choose a supported platform.', 422);
        return $platform;
    }

    public static function isDemoMode(): bool
    {
        try {
            $val = db()->query("SELECT value FROM app_settings WHERE key = 'demo_mode'")->fetchColumn();
            if ($val === 'true') return true;
            $hasDemo = (int) db()->query('SELECT COUNT(*) FROM social_accounts WHERE is_demo = TRUE')->fetchColumn();
            $hasLive = (int) db()->query('SELECT COUNT(*) FROM social_accounts WHERE is_demo = FALSE AND status = \'connected\'')->fetchColumn();
            return $hasDemo > 0 && $hasLive === 0;
        } catch (\Throwable) {
            return false;
        }
    }

    public static function lastSyncedAt(): ?string
    {
        try {
            $ts = db()->query('SELECT MAX(last_synced_at) FROM social_accounts WHERE status = \'connected\'')->fetchColumn();
            return $ts ?: null;
        } catch (\Throwable) {
            return null;
        }
    }

    private static function platformFilter(?string $platform, array &$args, string $col = 'platform'): string
    {
        if ($platform && in_array($platform, self::PLATFORMS, true)) {
            $args[] = $platform;
            return " AND $col = ?";
        }
        return '';
    }

    public static function kpis(array $range, ?string $platform = null): array
    {
        $pdo = db();

        $curArgs = [$range['from'], $range['to']];
        $pSql = self::platformFilter($platform, $curArgs);

        $curStmt = $pdo->prepare(
            "SELECT COALESCE(SUM(likes), 0) AS likes,
                    COALESCE(SUM(comments), 0) AS comments,
                    COALESCE(SUM(shares), 0) AS shares,
                    COALESCE(SUM(saves), 0) AS saves,
                    COALESCE(SUM(reactions), 0) AS reactions,
                    COALESCE(SUM(reach), 0) AS reach,
                    COALESCE(SUM(impressions), 0) AS impressions,
                    COALESCE(SUM(video_views), 0) AS video_views
             FROM engagement_analytics
             WHERE recorded_date BETWEEN ? AND ? $pSql"
        );
        $curStmt->execute($curArgs);
        $cur = $curStmt->fetch() ?: [];

        $prevArgs = [$range['prev_from'], $range['prev_to']];
        $pSqlPrev = self::platformFilter($platform, $prevArgs);
        $prevStmt = $pdo->prepare(
            "SELECT COALESCE(SUM(likes), 0) AS likes,
                    COALESCE(SUM(comments), 0) AS comments,
                    COALESCE(SUM(shares), 0) AS shares,
                    COALESCE(SUM(reach), 0) AS reach,
                    COALESCE(SUM(impressions), 0) AS impressions,
                    COALESCE(SUM(video_views), 0) AS video_views
             FROM engagement_analytics
             WHERE recorded_date BETWEEN ? AND ? $pSqlPrev"
        );
        $prevStmt->execute($prevArgs);
        $prev = $prevStmt->fetch() ?: [];

        // Followers & growth
        $fArgs = [];
        $fPlat = self::platformFilter($platform, $fArgs);
        $fStmt = $pdo->prepare("SELECT COALESCE(SUM(followers_count), 0) FROM social_accounts WHERE status = 'connected' $fPlat");
        $fStmt->execute($fArgs);
        $totalFollowers = (int) $fStmt->fetchColumn();

        $gArgs = [$range['from'], $range['to']];
        $gPlat = self::platformFilter($platform, $gArgs);
        $gStmt = $pdo->prepare(
            "SELECT COALESCE(SUM(new_followers), 0) AS new_followers,
                    COALESCE(SUM(unfollows), 0) AS unfollows,
                    COALESCE(SUM(net_growth), 0) AS net_growth
             FROM follower_growth
             WHERE recorded_date BETWEEN ? AND ? $gPlat"
        );
        $gStmt->execute($gArgs);
        $growth = $gStmt->fetch() ?: ['new_followers' => 0, 'unfollows' => 0, 'net_growth' => 0];

        $pgArgs = [$range['prev_from'], $range['prev_to']];
        $pgPlat = self::platformFilter($platform, $pgArgs);
        $pgStmt = $pdo->prepare(
            "SELECT COALESCE(SUM(net_growth), 0) AS net_growth
             FROM follower_growth WHERE recorded_date BETWEEN ? AND ? $pgPlat"
        );
        $pgStmt->execute($pgArgs);
        $prevNetGrowth = (int) $pgStmt->fetchColumn();

        $prevFollowerBase = max(1, $totalFollowers - (int) $growth['net_growth']);
        $followerGrowthPct = round(((int) $growth['net_growth'] / $prevFollowerBase) * 100, 2);

        $curLikes = (int) ($cur['likes'] ?? 0) + (int) ($cur['reactions'] ?? 0);
        $prevLikes = (int) ($prev['likes'] ?? 0) + (int) ($prev['reactions'] ?? 0);
        $curComments = (int) ($cur['comments'] ?? 0);
        $prevComments = (int) ($prev['comments'] ?? 0);
        $curShares = (int) ($cur['shares'] ?? 0);
        $curReach = (int) ($cur['reach'] ?? 0);
        $prevReach = (int) ($prev['reach'] ?? 0);

        $curInteractions = $curLikes + $curComments + $curShares;
        $prevInteractions = $prevLikes + $prevComments + (int) ($prev['shares'] ?? 0);

        $curEngRate = $curReach > 0 ? round(($curInteractions / $curReach) * 100, 2) : 0.0;
        $prevEngRate = $prevReach > 0 ? round(($prevInteractions / $prevReach) * 100, 2) : 0.0;

        // Published posts in range
        $ppArgs = [$range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59'];
        $ppPlat = self::platformFilter($platform, $ppArgs);
        $ppStmt = $pdo->prepare("SELECT COUNT(*) FROM published_posts WHERE published_at BETWEEN ? AND ? $ppPlat");
        $ppStmt->execute($ppArgs);
        $publishedPosts = (int) $ppStmt->fetchColumn();

        // Daily sparklines for the 4 primary KPI cards
        $spArgs = [$range['from'], $range['to']];
        $spPlat = self::platformFilter($platform, $spArgs, 'e.platform');
        $spStmt = $pdo->prepare(
            "SELECT e.recorded_date AS day,
                    COALESCE(SUM(fg.total_followers), 0) AS followers,
                    COALESCE(SUM(e.likes + COALESCE(e.reactions, 0)), 0) AS likes,
                    COALESCE(SUM(e.comments), 0) AS comments,
                    CASE WHEN COALESCE(SUM(e.reach), 0) > 0
                         THEN ROUND(((SUM(e.likes + e.comments + e.shares)::numeric / SUM(e.reach)) * 100), 2)
                         ELSE 0 END AS engagement_rate
             FROM engagement_analytics e
             LEFT JOIN follower_growth fg ON fg.account_id = e.account_id AND fg.recorded_date = e.recorded_date
             WHERE e.recorded_date BETWEEN ? AND ? $spPlat
             GROUP BY e.recorded_date
             ORDER BY e.recorded_date"
        );
        $spStmt->execute($spArgs);
        $sparkRows = $spStmt->fetchAll();

        return [
            'followers' => [
                'value'        => $totalFollowers,
                'new'          => (int) $growth['new_followers'],
                'unfollows'    => (int) $growth['unfollows'],
                'net_growth'   => (int) $growth['net_growth'],
                'prev_net'     => $prevNetGrowth,
                'growth_pct'   => $followerGrowthPct,
                'sparkline'    => array_map(fn($r) => ['day' => $r['day'], 'v' => (int) $r['followers']], $sparkRows),
            ],
            'likes' => [
                'value'      => $curLikes,
                'previous'   => $prevLikes,
                'growth_pct' => pct_change($curLikes, $prevLikes),
                'sparkline'  => array_map(fn($r) => ['day' => $r['day'], 'v' => (int) $r['likes']], $sparkRows),
            ],
            'comments' => [
                'value'      => $curComments,
                'new'        => $curComments,
                'previous'   => $prevComments,
                'growth_pct' => pct_change($curComments, $prevComments),
                'sparkline'  => array_map(fn($r) => ['day' => $r['day'], 'v' => (int) $r['comments']], $sparkRows),
            ],
            'engagement_rate' => [
                'value'       => $curEngRate,
                'previous'    => $prevEngRate,
                'delta'       => round($curEngRate - $prevEngRate, 2),
                'denominator' => 'Total Reach',
                'sparkline'   => array_map(fn($r) => ['day' => $r['day'], 'v' => (float) $r['engagement_rate']], $sparkRows),
            ],
            'additional' => [
                'shares'          => $curShares,
                'impressions'     => (int) ($cur['impressions'] ?? 0),
                'reach'           => $curReach,
                'video_views'     => (int) ($cur['video_views'] ?? 0),
                'published_posts' => $publishedPosts,
            ],
        ];
    }

    public static function platformCards(array $range, ?string $platform = null): array
    {
        $pdo = db();
        $accounts = $platform ? SocialAccount::byPlatform($platform) : SocialAccount::all();
        $byPlatform = [];
        foreach ($accounts as $a) {
            $byPlatform[$a['platform']][] = $a;
        }

        $cards = [];
        foreach ($platform ? [$platform] : self::PLATFORMS as $slug) {
            $accs = $byPlatform[$slug] ?? [];
            $live = array_values(array_filter($accs, static fn($account) => !$account['is_demo']));
            $accs = $live ?: $accs;
            $primary = $accs[0] ?? null;
            $knownFollowers = array_filter(array_column($accs, 'followers_count'), static fn($value) => $value !== null);
            $followers = $knownFollowers ? array_sum($knownFollowers) : null;

            $curStmt = $pdo->prepare(
                "SELECT COALESCE(SUM(likes), 0) AS likes,
                        MAX(page_likes) AS page_likes,
                        SUM(reactions) AS reactions,
                        COALESCE(SUM(comments), 0) AS comments,
                        COALESCE(SUM(shares), 0) AS shares,
                        SUM(saves) AS saves,
                        SUM(reach) AS reach,
                        SUM(impressions) AS impressions,
                        SUM(video_views) AS video_views,
                        SUM(reel_views) AS reel_views,
                        SUM(watch_time_minutes) AS watch_time_minutes,
                        ROUND(AVG(avg_view_duration_seconds)) AS avg_view_duration_seconds,
                        SUM(page_views) AS page_views,
                        SUM(profile_views) AS profile_views
                 FROM audience_snapshots
                 WHERE platform = ? AND snapshot_date BETWEEN ? AND ?"
            );
            $curStmt->execute([$slug, $range['from'], $range['to']]);
            $snap = $curStmt->fetch() ?: [];

            $gStmt = $pdo->prepare(
                "SELECT COALESCE(SUM(net_growth), 0) AS net_growth
                 FROM follower_growth WHERE platform = ? AND recorded_date BETWEEN ? AND ?"
            );
            $gStmt->execute([$slug, $range['from'], $range['to']]);
            $netGrowth = (int) $gStmt->fetchColumn();
            $growthPct = $followers > 0 ? round(($netGrowth / max(1, $followers - $netGrowth)) * 100, 2) : null;

            $likes = (int) ($snap['likes'] ?? 0);
            $comments = (int) ($snap['comments'] ?? 0);
            $shares = (int) ($snap['shares'] ?? 0);
            $reach = $snap['reach'] !== null ? (int) $snap['reach'] : null;
            $impressions = $snap['impressions'] !== null ? (int) $snap['impressions'] : null;
            $denom = $reach ?: $impressions ?: ($followers ?: null);
            $engRate = $denom ? round((($likes + $comments + $shares) / $denom) * 100, 2) : null;

            $metrics = match ($slug) {
                'facebook' => [
                    'followers'    => $primary ? $followers : null,
                    'page_likes'   => $snap['page_likes'] !== null ? (int) $snap['page_likes'] : null,
                    'reactions'    => $snap['reactions'] !== null ? (int) $snap['reactions'] : null,
                    'comments'     => $primary ? $comments : null,
                    'shares'       => $primary ? $shares : null,
                    'reach'        => $reach,
                    'impressions'  => $impressions,
                    'video_views'  => $snap['video_views'] !== null ? (int) $snap['video_views'] : null,
                ],
                'instagram' => [
                    'followers'   => $primary ? $followers : null,
                    'likes'       => $primary ? $likes : null,
                    'comments'    => $primary ? $comments : null,
                    'shares'      => $primary ? $shares : null,
                    'saves'       => $snap['saves'] !== null ? (int) $snap['saves'] : null,
                    'reach'       => $reach,
                    'impressions' => $impressions,
                    'reel_views'  => $snap['reel_views'] !== null ? (int) $snap['reel_views'] : null,
                ],
                'youtube' => [
                    'subscribers'               => $primary ? $followers : null,
                    'views'                     => $snap['video_views'] !== null ? (int) $snap['video_views'] : null,
                    'likes'                     => $primary ? $likes : null,
                    'comments'                  => $primary ? $comments : null,
                    'shares'                    => $primary ? $shares : null,
                    'watch_time_minutes'        => $snap['watch_time_minutes'] !== null ? (int) $snap['watch_time_minutes'] : null,
                    'avg_view_duration_seconds' => $snap['avg_view_duration_seconds'] !== null ? (int) $snap['avg_view_duration_seconds'] : null,
                ],
                'linkedin' => [
                    'followers'       => $primary ? $followers : null,
                    'reactions'       => $snap['reactions'] !== null ? (int) $snap['reactions'] : null,
                    'comments'        => $primary ? $comments : null,
                    'shares'          => $primary ? $shares : null,
                    'impressions'     => $impressions,
                    'page_views'      => $snap['page_views'] !== null ? (int) $snap['page_views'] : null,
                    'engagement_rate' => $engRate,
                ],
                'tiktok' => [
                    'followers'       => $primary ? $followers : null,
                    'video_views'     => $snap['video_views'] !== null ? (int) $snap['video_views'] : null,
                    'likes'           => $primary ? $likes : null,
                    'comments'        => $primary ? $comments : null,
                    'shares'          => $primary ? $shares : null,
                    'profile_views'   => $snap['profile_views'] !== null ? (int) $snap['profile_views'] : null,
                    'engagement_rate' => $engRate,
                ],
            };

            $cards[] = [
                'platform'        => $slug,
                'status'          => $primary['status'] ?? 'disconnected',
                'account_id'      => $primary['id'] ?? null,
                'account_name'    => $primary['account_name'] ?? 'Not connected',
                'handle'          => $primary['handle'] ?? null,
                'is_demo'         => (bool) ($primary['is_demo'] ?? false),
                'followers'       => $primary ? $followers : null,
                'growth_pct'      => $growthPct,
                'engagement_rate' => $engRate,
                'last_synced_at'  => $primary['last_synced_at'] ?? null,
                'metrics'         => $metrics,
            ];
        }

        return $cards;
    }

    public static function audienceGrowth(array $range, string $granularity = 'daily', ?string $platform = null): array
    {
        $pdo = db();
        $trunc = match ($granularity) {
            'weekly'  => "DATE_TRUNC('week', recorded_date)::date",
            'monthly' => "DATE_TRUNC('month', recorded_date)::date",
            'yearly'  => "DATE_TRUNC('year', recorded_date)::date",
            default   => 'recorded_date',
        };

        $args = [$range['from'], $range['to']];
        $pSql = self::platformFilter($platform, $args);

        $stmt = $pdo->prepare(
            "SELECT to_char($trunc, 'YYYY-MM-DD') AS period,
                    COALESCE(SUM(new_followers), 0) AS new_followers,
                    COALESCE(SUM(unfollows), 0) AS unfollows,
                    COALESCE(SUM(net_growth), 0) AS net_growth,
                    COALESCE(MAX(total_followers), 0) AS total_followers
             FROM follower_growth
             WHERE recorded_date BETWEEN ? AND ? $pSql
             GROUP BY 1 ORDER BY 1"
        );
        $stmt->execute($args);
        $series = $stmt->fetchAll();

        // Previous period comparison aligned by index
        $prevArgs = [$range['prev_from'], $range['prev_to']];
        $pSqlPrev = self::platformFilter($platform, $prevArgs);
        $prevStmt = $pdo->prepare(
            "SELECT to_char($trunc, 'YYYY-MM-DD') AS period,
                    COALESCE(SUM(net_growth), 0) AS prev_net_growth
             FROM follower_growth
             WHERE recorded_date BETWEEN ? AND ? $pSqlPrev
             GROUP BY 1 ORDER BY 1"
        );
        $prevStmt->execute($prevArgs);
        $prevRows = $prevStmt->fetchAll();

        foreach ($series as $i => &$row) {
            $row['new_followers']   = (int) $row['new_followers'];
            $row['unfollows']       = (int) $row['unfollows'];
            $row['net_growth']      = (int) $row['net_growth'];
            $row['total_followers'] = (int) $row['total_followers'];
            $row['prev_net_growth'] = isset($prevRows[$i]) ? (int) $prevRows[$i]['prev_net_growth'] : null;
        }

        // Platform breakdown lines
        $byPlatStmt = $pdo->prepare(
            "SELECT platform,
                    to_char($trunc, 'YYYY-MM-DD') AS period,
                    COALESCE(SUM(net_growth), 0) AS net_growth
             FROM follower_growth
             WHERE recorded_date BETWEEN ? AND ?
             GROUP BY platform, 2 ORDER BY 2"
        );
        $byPlatStmt->execute([$range['from'], $range['to']]);

        return [
            'granularity' => $granularity,
            'series'      => $series,
            'by_platform' => $byPlatStmt->fetchAll(),
        ];
    }

    public static function engagement(array $range, ?string $platform = null): array
    {
        $pdo = db();
        $args = [$range['from'], $range['to']];
        $pSql = self::platformFilter($platform, $args);

        $totStmt = $pdo->prepare(
            "SELECT COALESCE(SUM(likes), 0) AS likes,
                    COALESCE(SUM(comments), 0) AS comments,
                    COALESCE(SUM(shares), 0) AS shares,
                    SUM(saves) AS saves,
                    SUM(reactions) AS reactions,
                    COALESCE(SUM(reach), 0) AS reach,
                    COALESCE(SUM(impressions), 0) AS impressions
             FROM engagement_analytics
             WHERE recorded_date BETWEEN ? AND ? $pSql"
        );
        $totStmt->execute($args);
        $totals = $totStmt->fetch() ?: [];

        $likes = (int) ($totals['likes'] ?? 0);
        $comments = (int) ($totals['comments'] ?? 0);
        $shares = (int) ($totals['shares'] ?? 0);
        $saves = $totals['saves'] !== null ? (int) $totals['saves'] : null;
        $reactions = $totals['reactions'] !== null ? (int) $totals['reactions'] : null;
        $reach = (int) ($totals['reach'] ?? 0);

        $interactions = $likes + $comments + $shares + ($saves ?? 0);
        $engRate = $reach > 0 ? round(($interactions / $reach) * 100, 2) : 0.0;

        $trendStmt = $pdo->prepare(
            "SELECT to_char(recorded_date, 'YYYY-MM-DD') AS day,
                    COALESCE(SUM(likes), 0) AS likes,
                    COALESCE(SUM(comments), 0) AS comments,
                    COALESCE(SUM(shares), 0) AS shares,
                    COALESCE(SUM(saves), 0) AS saves,
                    CASE WHEN COALESCE(SUM(reach), 0) > 0
                         THEN ROUND(((SUM(likes + comments + shares)::numeric / SUM(reach)) * 100), 2)
                         ELSE 0 END AS engagement_rate
             FROM engagement_analytics
             WHERE recorded_date BETWEEN ? AND ? $pSql
             GROUP BY 1 ORDER BY 1"
        );
        $trendStmt->execute($args);

        $platStmt = $pdo->prepare(
            "SELECT platform,
                    COALESCE(SUM(likes), 0) AS likes,
                    COALESCE(SUM(comments), 0) AS comments,
                    COALESCE(SUM(shares), 0) AS shares,
                    SUM(saves) AS saves,
                    SUM(reactions) AS reactions,
                    COALESCE(SUM(reach), 0) AS reach,
                    CASE WHEN COALESCE(SUM(reach), 0) > 0
                         THEN ROUND(((SUM(likes + comments + shares)::numeric / SUM(reach)) * 100), 2)
                         ELSE 0 END AS engagement_rate
             FROM engagement_analytics
             WHERE recorded_date BETWEEN ? AND ?
             GROUP BY platform ORDER BY likes DESC"
        );
        $platStmt->execute([$range['from'], $range['to']]);

        $donut = [
            ['name' => 'Likes', 'value' => $likes],
            ['name' => 'Comments', 'value' => $comments],
            ['name' => 'Shares', 'value' => $shares],
        ];
        if ($saves !== null && $saves > 0) $donut[] = ['name' => 'Saves', 'value' => $saves];
        if ($reactions !== null && $reactions > 0) $donut[] = ['name' => 'Reactions', 'value' => $reactions];

        return [
            'totals' => [
                'likes'            => $likes,
                'comments'         => $comments,
                'shares'           => $shares,
                'saves'            => $saves,
                'reactions'        => $reactions,
                'reach'            => $reach,
                'impressions'      => (int) ($totals['impressions'] ?? 0),
                'engagement_rate'  => $engRate,
                'denominator_note' => 'Calculated as (Likes + Comments + Shares + Saves) / Total Reach × 100',
            ],
            'donut'       => $donut,
            'trend'       => $trendStmt->fetchAll(),
            'by_platform' => $platStmt->fetchAll(),
        ];
    }

    public static function activeTimes(?string $platform = null): array
    {
        $pdo = db();
        $args = [];
        $pSql = self::platformFilter($platform, $args);

        $stmt = $pdo->prepare(
            "SELECT day_of_week, hour_slot,
                    ROUND(AVG(active_score))::int AS active_score,
                    COALESCE(SUM(engagement_count), 0)::int AS engagement_count
             FROM audience_activity
             WHERE hour_slot BETWEEN 6 AND 23 $pSql
             GROUP BY day_of_week, hour_slot
             ORDER BY day_of_week, hour_slot"
        );
        $stmt->execute($args);
        $cells = $stmt->fetchAll();

        $peak = null;
        foreach ($cells as $c) {
            if ($peak === null || (int) $c['active_score'] > (int) $peak['active_score']) {
                $peak = $c;
            }
        }

        $days = [1 => 'Mon', 2 => 'Tue', 3 => 'Wed', 4 => 'Thu', 5 => 'Fri', 6 => 'Sat', 7 => 'Sun'];
        $rec = $peak
            ? sprintf(
                'Peak audience activity is %s around %s (score %d/100). Schedule key announcements 30 minutes prior.',
                $days[(int) $peak['day_of_week']] ?? 'Weekdays',
                date('g A', mktime((int) $peak['hour_slot'], 0)),
                (int) $peak['active_score']
            )
            : 'Insufficient activity data for recommendation.';

        return [
            'cells'          => $cells,
            'peak'           => $peak,
            'recommendation' => $rec,
        ];
    }

    public static function activeTimesFull(?string $platform = null): array
    {
        $pdo = db();
        $args = [];
        $pSql = self::platformFilter($platform, $args);

        // 24-hour curve (12:00 AM .. 11:00 PM) normalized via average score so overlapping audiences are not summed.
        $hrStmt = $pdo->prepare(
            "SELECT hour_slot,
                    ROUND(AVG(active_score))::int AS active_score,
                    ROUND(AVG(engagement_count))::int AS avg_engagement
             FROM audience_activity
             WHERE 1=1 $pSql
             GROUP BY hour_slot
             ORDER BY hour_slot"
        );
        $hrStmt->execute($args);
        $hourlyRaw = $hrStmt->fetchAll();

        $hourlyMap = [];
        foreach ($hourlyRaw as $r) {
            $hourlyMap[(int) $r['hour_slot']] = $r;
        }

        $levelFor = static function (?int $score): string {
            if ($score === null) return 'No Data';
            if ($score >= 80) return 'Very High';
            if ($score >= 60) return 'High';
            if ($score >= 35) return 'Moderate';
            return 'Low';
        };

        $hourly = [];
        for ($h = 0; $h < 24; $h++) {
            $row = $hourlyMap[$h] ?? null;
            $score = $row ? (int) $row['active_score'] : null;
            $hourly[] = [
                'hour'         => $h,
                'label'        => date('g:00 A', mktime($h, 0)),
                'short_label'  => date('g A', mktime($h, 0)),
                'active_score' => $score,
                'level'        => $levelFor($score),
            ];
        }

        // Per-platform recommendations
        $days = [1 => 'Monday', 2 => 'Tuesday', 3 => 'Wednesday', 4 => 'Thursday', 5 => 'Friday', 6 => 'Saturday', 7 => 'Sunday'];
        $recommendations = [];
        foreach (self::PLATFORMS as $slug) {
            $pRow = $pdo->prepare(
                "SELECT day_of_week, hour_slot, ROUND(AVG(active_score))::int AS active_score
                 FROM audience_activity
                 WHERE platform = ?
                 GROUP BY day_of_week, hour_slot
                 ORDER BY active_score DESC
                 LIMIT 1"
            );
            $pRow->execute([$slug]);
            $best = $pRow->fetch();

            $hist = $pdo->prepare(
                "SELECT ROUND(AVG(engagement_rate), 2) AS avg_er, COUNT(*) AS posts
                 FROM published_posts WHERE platform = ?"
            );
            $hist->execute([$slug]);
            $histRow = $hist->fetch() ?: ['avg_er' => null, 'posts' => 0];

            if ($best) {
                $dow = (int) $best['day_of_week'];
                $hr  = (int) $best['hour_slot'];
                $score = (int) $best['active_score'];
                $timeStr = date('g:00 A', mktime($hr, 0));
                $dayName = $days[$dow] ?? 'Tuesday';

                // Next occurrence of that weekday & hour in Asia/Colombo
                $tz = new DateTimeZone('Asia/Colombo');
                $now = new DateTimeImmutable('now', $tz);
                $target = $now->modify("next $dayName")->setTime($hr, 0);
                if ((int) $now->format('N') === $dow && (int) $now->format('G') < $hr) {
                    $target = $now->setTime($hr, 0);
                }

                $platLabel = ucfirst($slug === 'youtube' ? 'YouTube' : ($slug === 'linkedin' ? 'LinkedIn' : ($slug === 'tiktok' ? 'TikTok' : $slug)));
                $recommendations[] = [
                    'platform'           => $slug,
                    'has_data'           => true,
                    'best_day'           => $dayName,
                    'best_hour'          => $hr,
                    'best_time_label'    => $timeStr,
                    'activity_score'     => $score,
                    'activity_level'     => $levelFor($score),
                    'historical_er'      => $histRow['avg_er'] !== null ? (float) $histRow['avg_er'] : null,
                    'historical_posts'   => (int) ($histRow['posts'] ?? 0),
                    'headline'           => "Your $platLabel audience is most active around $timeStr on {$dayName}s.",
                    'reason'             => "Average activity score reaches $score/100 ($dayName at $timeStr) with " . ($histRow['avg_er'] !== null ? "{$histRow['avg_er']}% average engagement rate." : "consistent follower presence."),
                    'recommended_iso'    => $target->format('Y-m-d\TH:i'),
                ];
            } else {
                $recommendations[] = [
                    'platform'        => $slug,
                    'has_data'        => false,
                    'best_day'        => null,
                    'best_time_label' => 'No Data Available',
                    'activity_level'  => 'No Data',
                    'headline'        => "No audience activity insights available for " . ucfirst($slug) . " yet.",
                    'reason'          => 'Connect an authorized account with insights permissions to calculate best posting times.',
                    'recommended_iso' => null,
                ];
            }
        }

        return [
            'timezone'        => 'Asia/Colombo',
            'hourly'          => $hourly,
            'recommendations' => $recommendations,
            'note'            => 'Combined view averages normalized activity scores across connected platforms without double-counting overlapping audiences.',
        ];
    }

    public static function postTimeline(int $postId): array
    {
        $pdo = db();
        $pStmt = $pdo->prepare('SELECT * FROM published_posts WHERE id = ?');
        $pStmt->execute([$postId]);
        $post = $pStmt->fetch();
        if (!$post) return [];

        $tStmt = $pdo->prepare(
            "SELECT interval_label, likes, comments, shares, saves, reach, impressions, video_views, engagement_rate
             FROM post_analytics
             WHERE published_post_id = ?
             ORDER BY CASE interval_label
                WHEN '15m' THEN 1 WHEN '30m' THEN 2 WHEN '1h' THEN 3 WHEN '3h' THEN 4
                WHEN '6h' THEN 5 WHEN '12h' THEN 6 WHEN '24h' THEN 7 WHEN '48h' THEN 8 ELSE 9 END"
        );
        $tStmt->execute([$postId]);
        $rows = $tStmt->fetchAll();

        $labels = [
            '15m' => 'After 15 Minutes', '30m' => 'After 30 Minutes', '1h' => 'After 1 Hour',
            '3h'  => 'After 3 Hours',    '6h'  => 'After 6 Hours',    '12h' => 'After 12 Hours',
            '24h' => 'After 24 Hours',   '48h' => 'After 48 Hours',   '7d'  => 'After 7 Days',
        ];

        $byKey = [];
        foreach ($rows as $r) $byKey[$r['interval_label']] = $r;

        $timeline = [];
        foreach ($labels as $k => $title) {
            $r = $byKey[$k] ?? null;
            $timeline[] = [
                'interval'        => $k,
                'label'           => $title,
                'available'       => $r !== null,
                'views'           => $r && $r['video_views'] !== null ? (int) $r['video_views'] : null,
                'reach'           => $r && $r['reach'] !== null ? (int) $r['reach'] : null,
                'impressions'     => $r && $r['impressions'] !== null ? (int) $r['impressions'] : null,
                'engagement'      => $r ? ((int) $r['likes'] + (int) $r['comments'] + (int) $r['shares']) : null,
                'engagement_rate' => $r && $r['engagement_rate'] !== null ? (float) $r['engagement_rate'] : null,
            ];
        }

        return ['post' => $post, 'timeline' => $timeline];
    }

    public static function periodReport(string $type = 'weekly', ?string $platform = null): array
    {
        $range = match ($type) {
            'daily'   => resolve_date_range('today'),
            'monthly' => resolve_date_range('this_month'),
            default   => resolve_date_range('7d'),
        };

        $kpis = self::kpis($range, $platform);
        $comparison = self::platformComparison($range);
        $posts = self::topPosts($range, $platform, 'engagement');
        $bestPlatform = null;
        foreach ($comparison as $c) {
            if ($bestPlatform === null || ((float) ($c['engagement_rate'] ?? 0)) > ((float) ($bestPlatform['engagement_rate'] ?? 0))) {
                $bestPlatform = $c;
            }
        }

        return [
            'type'          => $type,
            'timezone'      => 'Asia/Colombo',
            'period'        => $range,
            'summary'       => [
                'posts_published' => $kpis['additional']['published_posts'] ?? 0,
                'views'           => $kpis['additional']['video_views'] ?? 0,
                'reach'           => $kpis['additional']['reach'] ?? 0,
                'impressions'     => $kpis['additional']['impressions'] ?? 0,
                'engagement'      => ($kpis['likes']['value'] ?? 0) + ($kpis['comments']['value'] ?? 0) + ($kpis['additional']['shares'] ?? 0),
                'engagement_rate' => $kpis['engagement_rate']['value'] ?? 0,
            ],
            'best_platform' => $bestPlatform,
            'best_post'     => $posts[0] ?? null,
            'comparison'    => $comparison,
            'posts'         => $posts,
        ];
    }

    public static function ageDistribution(?string $platform = null): array
    {
        $pdo = db();
        $args = [];
        $pSql = self::platformFilter($platform, $args);

        $stmt = $pdo->prepare(
            "SELECT age_group,
                    COALESCE(SUM(audience_count), 0) AS audience_count,
                    ROUND(AVG(percentage), 1) AS percentage
             FROM audience_demographics
             WHERE is_authorized = TRUE $pSql
             GROUP BY age_group
             ORDER BY CASE age_group
                WHEN '13-17' THEN 1 WHEN '18-24' THEN 2 WHEN '25-34' THEN 3
                WHEN '35-44' THEN 4 WHEN '45-54' THEN 5 ELSE 6 END"
        );
        $stmt->execute($args);
        $groups = $stmt->fetchAll();

        $byPlat = $pdo->query(
            "SELECT platform, age_group, SUM(audience_count) AS audience_count, ROUND(AVG(percentage), 1) AS percentage
             FROM audience_demographics WHERE is_authorized = TRUE
             GROUP BY platform, age_group ORDER BY platform, age_group"
        )->fetchAll();

        return [
            'available'   => count($groups) > 0,
            'note'        => count($groups) > 0
                ? 'Showing only verified age demographics supplied by authorized platform APIs (LinkedIn & TikTok omitted unless Business Insights scopes are granted).'
                : 'Age demographics are not supplied by the selected platform API permissions.',
            'groups'      => $groups,
            'by_platform' => $byPlat,
        ];
    }

    public static function countries(?string $platform = null): array
    {
        $pdo = db();
        $args = [];
        $pSql = self::platformFilter($platform, $args);

        $stmt = $pdo->prepare(
            "SELECT country_code, country_name,
                    COALESCE(SUM(audience_count), 0) AS audience_count,
                    ROUND(AVG(percentage), 1) AS percentage,
                    ROUND(AVG(growth_pct), 1) AS growth_pct
             FROM audience_countries
             WHERE 1=1 $pSql
             GROUP BY country_code, country_name
             ORDER BY audience_count DESC
             LIMIT 10"
        );
        $stmt->execute($args);
        $top = $stmt->fetchAll();

        $byPlat = $pdo->query(
            "SELECT country_code, country_name, platform, SUM(audience_count) AS audience_count
             FROM audience_countries GROUP BY country_code, country_name, platform ORDER BY audience_count DESC"
        )->fetchAll();

        return [
            'top_countries' => $top,
            'by_platform'   => $byPlat,
        ];
    }

    public static function platformComparison(array $range): array
    {
        $cards = self::platformCards($range);
        $rows = [];
        foreach ($cards as $c) {
            $m = $c['metrics'];
            $rows[] = [
                'platform'        => $c['platform'],
                'status'          => $c['status'],
                'followers'       => $c['followers'],
                'growth_pct'      => $c['growth_pct'],
                'likes'           => $m['likes'] ?? $m['reactions'] ?? null,
                'comments'        => $m['comments'] ?? null,
                'shares'          => $m['shares'] ?? null,
                'reach'           => $m['reach'] ?? null,
                'views'           => $m['views'] ?? $m['video_views'] ?? $m['reel_views'] ?? null,
                'engagement_rate' => $c['engagement_rate'],
            ];
        }
        return $rows;
    }

    public static function topPosts(array $range, ?string $platform = null, string $sort = 'engagement'): array
    {
        $pdo = db();
        $args = [$range['from'] . ' 00:00:00', $range['to'] . ' 23:59:59'];
        $pSql = self::platformFilter($platform, $args);

        $orderSql = match ($sort) {
            'likes'    => 'likes DESC',
            'comments' => 'comments DESC',
            'reach'    => 'COALESCE(reach, 0) DESC',
            default    => 'COALESCE(engagement_rate, 0) DESC, (likes + comments + shares) DESC',
        };

        $stmt = $pdo->prepare(
            "SELECT id, platform, post_url, thumbnail_url, description, published_at,
                    likes, comments, shares, saves, reach, impressions, video_views, engagement_rate, is_demo
             FROM published_posts
             WHERE published_at BETWEEN ? AND ? $pSql
             ORDER BY $orderSql
             LIMIT 25"
        );
        $stmt->execute($args);
        return $stmt->fetchAll();
    }

    public static function recentActivities(int $limit = 12): array
    {
        $pdo = db();
        $stmt = $pdo->query(
            "SELECT id, action, entity_type, description, created_at, 'activity' AS source
             FROM admin_activity_logs
             ORDER BY created_at DESC
             LIMIT " . (int) $limit
        );
        return $stmt->fetchAll();
    }

    // Legacy compatibility helpers used by older sub-pages
    public static function engagementByPlatform(int $days = 30): array
    {
        $stmt = db()->prepare(
            "SELECT platform, COUNT(*) AS posts, COALESCE(SUM(likes),0) AS likes,
                    COALESCE(SUM(comments),0) AS comments, COALESCE(SUM(shares),0) AS shares,
                    COALESCE(SUM(impressions),0) AS impressions
             FROM detected_public_posts
             WHERE detected_at >= NOW() - (? || ' days')::interval
             GROUP BY platform ORDER BY posts DESC"
        );
        $stmt->execute([$days]);
        return $stmt->fetchAll();
    }

    public static function sentimentTrend(int $days = 14): array
    {
        $stmt = db()->prepare(
            "SELECT to_char(detected_at::date, 'YYYY-MM-DD') AS day,
                    COUNT(*) FILTER (WHERE sentiment = 'positive') AS positive,
                    COUNT(*) FILTER (WHERE sentiment = 'neutral') AS neutral,
                    COUNT(*) FILTER (WHERE sentiment = 'negative') AS negative,
                    COUNT(*) AS total
             FROM detected_public_posts
             WHERE detected_at >= NOW() - (? || ' days')::interval
             GROUP BY 1 ORDER BY 1"
        );
        $stmt->execute([$days]);
        return $stmt->fetchAll();
    }

    public static function topLeadersByEngagement(int $limit = 5): array
    {
        $stmt = db()->prepare(
            "SELECT l.id, l.name, l.party, COUNT(d.id) AS posts,
                    COALESCE(SUM(d.likes + d.comments + d.shares),0) AS engagement
             FROM tracked_leaders l
             LEFT JOIN detected_public_posts d ON d.leader_id = l.id
             WHERE l.is_active = TRUE
             GROUP BY l.id, l.name, l.party
             ORDER BY engagement DESC LIMIT " . (int) $limit
        );
        $stmt->execute();
        return $stmt->fetchAll();
    }

    public static function platformGrowth(array $range, ?string $platform = null): array
    {
        $args = [$range['from'], $range['to']];
        $platformSql = self::platformFilter($platform, $args);
        $stmt = db()->prepare("WITH snapshots AS (
            SELECT DISTINCT ON (1, platform, metric_key) to_char(snapshot_date, 'YYYY-MM') AS month,
                   platform, metric_key, metric_value
            FROM analytics_snapshots WHERE snapshot_date BETWEEN ? AND ? $platformSql
            ORDER BY 1, platform, metric_key, snapshot_date DESC, id DESC
        ) SELECT month, metric_key, SUM(metric_value) AS metric_value
          FROM snapshots GROUP BY month, metric_key ORDER BY month, metric_key");
        $stmt->execute($args);
        return $stmt->fetchAll();
    }

    public static function overview(): array
    {
        return [
            'detected'          => DetectedPost::stats(),
            'content'           => Post::stats(),
            'accounts'          => SocialAccount::totals(),
            'published'         => Post::publishedStats(),
            'posts_by_platform' => DetectedPost::byPlatform(),
        ];
    }
}
