<?php
// Monitoring pipeline: sync orchestration, keyword matching, sentiment classification,
// rate-limit aware scheduling, and sync logging.

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

class MonitoringService
{
    /**
     * Simple lexicon-based sentiment classification.
     * Real deployments should call an authorized NLP service; this keeps
     * classification deterministic and offline-capable.
     */
    public static function classifySentiment(string $text): string
    {
        $positive = ['great', 'excellent', 'success', 'win', 'victory', 'support', 'hope', 'progress', 'achievement', 'brilliant', 'strong', 'love', 'best', 'congratulations'];
        $negative = ['fail', 'scandal', 'corrupt', 'lie', 'crisis', 'protest', 'anger', 'bad', 'worst', 'shame', 'ban', 'resign', 'criticize', 'against', 'reject'];

        $t = ' ' . strtolower($text) . ' ';
        $pos = 0; $neg = 0;
        foreach ($positive as $w) if (str_contains($t, $w)) $pos++;
        foreach ($negative as $w) if (str_contains($t, $w)) $neg++;

        if ($pos > $neg) return 'positive';
        if ($neg > $pos) return 'negative';
        return 'neutral';
    }

    public static function relevanceScore(string $content, array $keywords): float
    {
        if (!$keywords) return 0.0;
        $t = strtolower($content);
        $hits = 0;
        foreach ($keywords as $k) {
            if (str_contains($t, strtolower($k))) $hits++;
        }
        return round(min(1.0, $hits / count($keywords) + 0.2), 2);
    }

    /** Record a synchronization run for auditability. */
    public static function logSync(string $platform, string $status, ?string $message = null, int $items = 0): void
    {
        db()->prepare(
            'INSERT INTO admin_activity_logs (admin_id, action, entity_type, entity_id, description)
             VALUES (NULL, ?, ?, NULL, ?)'
        )->execute(['sync.' . $status, 'social_account', "[$platform] $status — $message ($items items)"]);
    }

    /** Fetch active keywords used for monitoring. */
    public static function activeKeywords(): array
    {
        return db()->query('SELECT id, keyword, leader_id FROM tracked_keywords WHERE is_active = TRUE')->fetchAll();
    }
}
