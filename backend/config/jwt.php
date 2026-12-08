<?php
// Minimal HS256 JWT implementation (no external dependencies).

declare(strict_types=1);

function jwt_secret(): string
{
    $secret = getenv('JWT_SECRET');
    if (!$secret || strlen($secret) < 16) {
        throw new RuntimeException('JWT_SECRET is not configured');
    }
    return $secret;
}

function base64url_encode(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64url_decode(string $data): string|false
{
    $pad = strlen($data) % 4;
    if ($pad) $data .= str_repeat('=', 4 - $pad);
    return base64_decode(strtr($data, '-_', '+/'), true);
}

function jwt_encode(array $payload): string
{
    $header  = base64url_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $body    = base64url_encode(json_encode($payload));
    $sig     = base64url_encode(hash_hmac('sha256', "$header.$body", jwt_secret(), true));
    return "$header.$body.$sig";
}

function jwt_decode(string $token): ?array
{
    $parts = explode('.', $token);
    if (count($parts) !== 3) return null;
    [$h, $p, $s] = $parts;

    $expected = base64url_encode(hash_hmac('sha256', "$h.$p", jwt_secret(), true));
    if (!hash_equals($expected, $s)) return null;

    $header = json_decode(base64url_decode($h) ?: '', true);
    if (($header['alg'] ?? '') !== 'HS256') return null;

    $payload = json_decode(base64url_decode($p) ?: '', true);
    if (!is_array($payload)) return null;
    if (!is_int($payload['exp'] ?? null) || $payload['exp'] <= time()) return null;

    return $payload;
}

function jwt_create(array $user, bool $remember): string
{
    $ttl = max(60, min(604800, (int) (getenv('JWT_EXPIRES_IN') ?: 86400)));
    if (!$remember) $ttl = min($ttl, 3600);
    return jwt_encode([
        'sub'   => $user['id'],
        'email' => $user['email'],
        'name'  => trim(($user['first_name'] ?? '') . ' ' . ($user['last_name'] ?? '')),
        'role'  => $user['role'] ?? 'admin',
        'iat'   => time(),
        'exp'   => time() + $ttl,
        'jti'   => bin2hex(random_bytes(16)),
    ]);
}
