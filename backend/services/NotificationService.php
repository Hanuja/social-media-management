<?php
// Notification creation helpers.

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../models/Notification.php';

class NotificationService
{
    public static function create(?int $adminId, string $type, string $title, string $message, ?string $link = null): void
    {
        db()->prepare(
            'INSERT INTO notifications (admin_id, type, title, message, link) VALUES (?, ?, ?, ?, ?)'
        )->execute([$adminId, $type, $title, $message, $link]);
    }

    public static function notifyAdmins(string $type, string $title, string $message, ?string $link = null): void
    {
        foreach (db()->query('SELECT id FROM admins WHERE is_active = TRUE')->fetchAll() as $a) {
            self::create((int) $a['id'], $type, $title, $message, $link);
        }
    }

    public static function unreadCount(?int $adminId): int
    {
        return Notification::unreadCount($adminId);
    }
}
