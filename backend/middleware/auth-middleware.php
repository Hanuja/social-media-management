<?php
// JWT authentication middleware. Call auth_required() at the top of protected endpoints.

declare(strict_types=1);

require_once __DIR__ . '/../config/jwt.php';
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/validation.php';

function bearer_token(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    return preg_match('/\ABearer[ \t]+([^\s]+)[ \t]*\z/i', $header, $matches) ? $matches[1] : null;
}

function current_admin(): ?array
{
    static $admin = null;
    static $resolved = false;
    if ($resolved) return $admin;
    $resolved = true;

    $token = bearer_token();
    if ($token === null) return null;
    $payload = jwt_decode($token);
    if (!$payload || empty($payload['sub'])) return null;

    $stmt = db()->prepare('SELECT * FROM admins WHERE id = ? AND is_active = TRUE
        AND NOT EXISTS (SELECT 1 FROM revoked_admin_sessions WHERE token_hash = ?)');
    $stmt->execute([(int) $payload['sub'], hash('sha256', $token)]);
    $admin = $stmt->fetch() ?: null;
    return $admin;
}

function auth_required(): array
{
    $admin = current_admin();
    if (!$admin) {
        error_response('Authentication required', 401);
    }
    return $admin;
}

function optional_auth(): ?array
{
    return current_admin();
}
