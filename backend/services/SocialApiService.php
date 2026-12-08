<?php
// Authorized social platform API integrations.
// IMPORTANT: Each platform only exposes data the connected account/token is
// permitted to access. Tokens live server-side only and are never sent to React.
// Implementations here define the contract + credential storage; live calls are
// gated behind configured access tokens and respect documented rate limits.

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../models/SocialAccount.php';

class SocialApiService
{
    /**
     * Returns a safe descriptor of what a platform integration can do.
     * Real sync() implementations would call the official APIs:
     *  - Meta Graph API:   GET /{page-id}/posts, /{ig-user-id}/media
     *  - YouTube Data API: GET /youtube/v3/search?channelId=...&type=video
     *  - TikTok API:       GET /v2/video/list/ (Research/Display API scopes)
     *  - LinkedIn API:     GET /v2/ugcPosts author=urn:li:person|organization:...
     */
    public static function platformCapabilities(): array
    {
        return [
            'meta'      => ['name' => 'Meta (Facebook & Instagram)', 'scopes' => ['pages_read_engagement', 'instagram_basic'], 'public_monitoring' => 'limited'],
            'youtube'   => ['name' => 'YouTube Data API',           'scopes' => ['youtube.readonly'],                          'public_monitoring' => 'yes'],
            'tiktok'    => ['name' => 'TikTok API',                  'scopes' => ['video.list'],                                'public_monitoring' => 'restricted'],
            'linkedin'  => ['name' => 'LinkedIn API',                'scopes' => ['r_member_social', 'rw_organization_admin'],  'public_monitoring' => 'limited'],
        ];
    }

    /** Whether an account has usable credentials stored server-side. */
    public static function hasCredentials(int $accountId): bool
    {
        $stmt = db()->prepare('SELECT access_token_encrypted, token_expires_at FROM social_accounts WHERE id = ?');
        $stmt->execute([$accountId]);
        $row = $stmt->fetch();
        if (!$row || !$row['access_token_encrypted']) return false;
        if ($row['token_expires_at'] && strtotime($row['token_expires_at']) < time()) return false;
        return true;
    }

    /**
     * Encrypt/decrypt helper for tokens at rest (AES-256-GCM, separate from JWT signing).
     */
    public static function encryptToken(string $plain): string
    {
        $iv = random_bytes(12);
        $tag = '';
        $ct = openssl_encrypt($plain, 'aes-256-gcm', self::key(), OPENSSL_RAW_DATA, $iv, $tag);
        if ($ct === false) throw new RuntimeException('Unable to encrypt OAuth credentials.');
        return 'v1:' . base64_encode($iv . $tag . $ct);
    }

    public static function decryptToken(string $blob): ?string
    {
        if (!str_starts_with($blob, 'v1:')) return null;
        $key = self::key();
        $raw = base64_decode(substr($blob, 3), true);
        if ($raw === false || strlen($raw) < 29) return null;
        $iv = substr($raw, 0, 12);
        $tag = substr($raw, 12, 16);
        $ct  = substr($raw, 28);
        $pt  = openssl_decrypt($ct, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
        return $pt === false ? null : $pt;
    }

    private static function key(): string
    {
        $key = getenv('SOCIAL_OAUTH_TOKEN_KEY') ?: '';
        if (!preg_match('/^[a-f0-9]{64}$/iD', $key)) throw new RuntimeException('OAuth token encryption key is not configured.');
        return hex2bin($key);
    }
}
