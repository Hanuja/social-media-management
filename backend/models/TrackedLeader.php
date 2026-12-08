<?php
// Tracked political leader data access.

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

class TrackedLeader
{
    public static function all(bool $activeOnly = true): array
    {
        $sql = 'SELECT l.*,
                    (SELECT COUNT(*) FROM detected_public_posts d WHERE d.leader_id = l.id) AS detected_posts,
                    (SELECT COUNT(*) FROM detected_public_posts d WHERE d.leader_id = l.id AND d.sentiment = \'positive\') AS positive_posts,
                    (SELECT COUNT(*) FROM detected_public_posts d WHERE d.leader_id = l.id AND d.sentiment = \'negative\') AS negative_posts
                FROM tracked_leaders l';
        if ($activeOnly) $sql .= ' WHERE l.is_active = TRUE';
        $sql .= ' ORDER BY l.name';
        return db()->query($sql)->fetchAll();
    }

    public static function find(int $id): ?array
    {
        $stmt = db()->prepare('SELECT * FROM tracked_leaders WHERE id = ?');
        $stmt->execute([$id]);
        return $stmt->fetch() ?: null;
    }

    public static function countsByParty(): array
    {
        return db()->query(
            "SELECT COALESCE(party,'Independent') AS party, COUNT(*) AS leaders
             FROM tracked_leaders WHERE is_active = TRUE GROUP BY party ORDER BY leaders DESC"
        )->fetchAll();
    }
}
