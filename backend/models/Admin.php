<?php
// Admin (user) data access.

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';

class Admin
{
    public static function findByEmail(string $email): ?array
    {
        $stmt = db()->prepare('SELECT * FROM admins WHERE email = ? LIMIT 1');
        $stmt->execute([$email]);
        return $stmt->fetch() ?: null;
    }

    public static function findById(int $id): ?array
    {
        $stmt = db()->prepare('SELECT * FROM admins WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        return $stmt->fetch() ?: null;
    }

    public static function touchLogin(int $id): void
    {
        db()->prepare('UPDATE admins SET last_login_at = NOW(), updated_at = NOW() WHERE id = ?')
            ->execute([$id]);
    }

    public static function all(): array
    {
        return db()->query('SELECT id, name, email, role, avatar_url, is_active, last_login_at, created_at FROM admins ORDER BY id')->fetchAll();
    }
}
