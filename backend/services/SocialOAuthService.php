<?php

declare(strict_types=1);

final class SocialOAuthException extends RuntimeException {}

final class SocialOAuthService
{
    private const PROVIDERS = [
        'facebook' => ['https://www.facebook.com/%s/dialog/oauth', 'pages_show_list,pages_read_engagement'],
        'instagram' => ['https://www.instagram.com/oauth/authorize', 'instagram_business_basic'],
        'youtube' => ['https://accounts.google.com/o/oauth2/v2/auth', 'https://www.googleapis.com/auth/youtube.readonly'],
        'tiktok' => ['https://www.tiktok.com/v2/auth/authorize/', 'user.info.basic,user.info.profile,user.info.stats'],
        'linkedin' => ['https://www.linkedin.com/oauth/v2/authorization', 'openid profile'],
    ];

    public const PUBLISH_SCOPES = [
        'facebook' => 'pages_manage_posts',
        'instagram' => 'instagram_business_content_publish',
        'youtube' => 'https://www.googleapis.com/auth/youtube.upload',
        'linkedin' => 'w_member_social',
    ];

    public static function publishingEnabled(string $platform): bool
    {
        return isset(self::PUBLISH_SCOPES[$platform])
            && in_array($platform, array_map('trim', explode(',', strtolower((string) getenv('SOCIAL_PUBLISH_PLATFORMS')))), true);
    }

    public static function youtubePublishingPolicyReady(): bool
    {
        return getenv('YOUTUBE_PUBLISH_POLICY_READY') === '1';
    }

    /** Accept provider scope strings or a list of permissions; retain only actual scope tokens. */
    public static function scopeList(mixed $scopes): array
    {
        $values = is_array($scopes) ? $scopes : [$scopes];
        $list = [];
        foreach ($values as $value) {
            if (!is_string($value)) continue;
            array_push($list, ...preg_split('/[\s,]+/', $value, -1, PREG_SPLIT_NO_EMPTY));
        }
        return array_values(array_unique($list));
    }

    public static function providers(): array
    {
        return array_keys(self::PROVIDERS);
    }

    public static function configured(string $platform): bool
    {
        if (!isset(self::PROVIDERS[$platform]) || !function_exists('curl_init') || !function_exists('openssl_encrypt')) return false;
        $root = getenv('SOCIAL_OAUTH_APP_URL') ?: '';
        $url = parse_url($root);
        if (!$url || empty($url['host']) || !in_array($url['path'] ?? '', ['', '/'], true)
            || isset($url['user']) || isset($url['pass']) || isset($url['query']) || isset($url['fragment'])) return false;
        $scheme = $url['scheme'] ?? '';
        $allowHttp = match ($platform) {
            'facebook' => $url['host'] === 'localhost' && getenv('APP_ENV') === 'development',
            'youtube' => in_array($url['host'], ['localhost', '127.0.0.1'], true),
            default => false,
        };
        if ($scheme !== 'https' && !($scheme === 'http' && $allowHttp)) return false;
        if (in_array($platform, ['facebook', 'instagram'], true) && !preg_match('/^v[0-9]+\.[0-9]+$/D', self::metaVersion())) return false;
        if ($platform === 'facebook') {
            $configId = trim((string) getenv('FACEBOOK_OAUTH_CONFIG_ID'));
            if ($configId !== '' && !preg_match('/^[1-9][0-9]{0,29}$/D', $configId)) return false;
        }
        return self::setting($platform, 'CLIENT_ID') !== '' && self::setting($platform, 'CLIENT_SECRET') !== ''
            && preg_match('/^[a-f0-9]{64}$/iD', getenv('SOCIAL_OAUTH_TOKEN_KEY') ?: '') === 1;
    }

    public static function requireConfiguration(string $platform): void
    {
        if (!self::configured($platform)) throw new SocialOAuthException('OAuth is not configured for this platform.', 503);
    }

    public static function authorize(string $platform, string $state, ?string $verifier): string
    {
        self::requireConfiguration($platform);
        [$url, $scope] = self::PROVIDERS[$platform];
        if (self::publishingEnabled($platform) && ($platform !== 'youtube' || self::youtubePublishingPolicyReady())) {
            $scope .= (in_array($platform, ['youtube', 'linkedin'], true) ? ' ' : ',') . self::PUBLISH_SCOPES[$platform];
        }
        $params = [
            $platform === 'tiktok' ? 'client_key' : 'client_id' => self::setting($platform, 'CLIENT_ID'),
            'redirect_uri' => self::redirect($platform),
            'response_type' => 'code',
            'scope' => $scope,
            'state' => $state,
        ];
        if ($platform === 'facebook') {
            $url = sprintf($url, self::metaVersion());
            $configId = trim((string) getenv('FACEBOOK_OAUTH_CONFIG_ID'));
            if ($configId !== '') {
                unset($params['scope']);
                $params['config_id'] = $configId;
            } else {
                $params['auth_type'] = 'rerequest';
            }
        }
        if ($platform === 'instagram') $params += ['enable_fb_login' => '0', 'force_authentication' => '1'];
        if ($platform === 'youtube') {
            $params += [
                'access_type' => 'offline', 'prompt' => 'consent select_account',
                'code_challenge_method' => 'S256',
                'code_challenge' => rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '='),
            ];
        }
        return $url . '?' . self::form($params);
    }

    public static function exchange(string $platform, string $code, ?string $verifier, ?string $wantedId): array
    {
        self::requireConfiguration($platform);
        $credentials = self::client($platform);
        $params = $credentials + ['grant_type' => 'authorization_code', 'code' => $code, 'redirect_uri' => self::redirect($platform)];
        if ($platform === 'youtube') $params['code_verifier'] = $verifier;

        if ($platform === 'facebook') {
            $url = self::metaGraph('facebook') . '/oauth/access_token';
            unset($params['grant_type']);
            $short = self::token(self::request($url, $params), $platform);
            $long = self::token(self::request($url, $credentials + ['grant_type' => 'fb_exchange_token', 'fb_exchange_token' => $short['access']]), $platform);
            $permissions = self::request(self::metaGraph('facebook') . '/me/permissions', self::facebookProof($long['access']), $long['access']);
            $granted = array_column(array_filter($permissions['data'] ?? [], static fn($p) => ($p['status'] ?? '') === 'granted'), 'permission');
            if (array_diff(explode(',', self::PROVIDERS['facebook'][1]), $granted)) {
                throw new SocialOAuthException('Facebook must grant both requested Page permissions.', 422);
            }
            // /me/accounts omits scopes; preserve the grants verified with the parent user token.
            $long['scopes'] = implode(',', self::scopeList($granted));
            return self::facebookPages($long, $wantedId);
        }

        $response = self::request(self::tokenUrl($platform), [], null, $params, $platform === 'instagram');
        $token = self::token($platform === 'instagram' ? ($response['data'][0] ?? $response) : $response, $platform);
        if ($platform === 'instagram') {
            $token = self::token(self::request('https://graph.instagram.com/access_token', [
                'grant_type' => 'ig_exchange_token', 'client_secret' => $credentials['client_secret'], 'access_token' => $token['access'],
            ]), $platform, $token);
        }
        return array_map(static fn($profile) => ['profile' => $profile, 'token' => $token], self::profiles($platform, $token));
    }

    public static function refresh(string $platform, array $token): array
    {
        if ($platform === 'instagram' && $token['expires'] > time() && $token['expires'] - time() <= 7 * 86400) {
            return self::token(self::request('https://graph.instagram.com/refresh_access_token', [
                'grant_type' => 'ig_refresh_token', 'access_token' => $token['access'],
            ]), $platform, $token);
        }
        if (!$token['expires'] || $token['expires'] > time() + 60) return $token;
        if (!$token['refresh']) {
            if ($token['expires'] > time()) return $token;
            throw new SocialOAuthException('Connection expired. Reconnect this account.', 409);
        }
        return self::token(self::request(self::tokenUrl($platform), [], null, self::client($platform) + [
            'grant_type' => 'refresh_token', 'refresh_token' => $token['refresh'],
        ]), $platform, $token);
    }

    public static function profile(string $platform, string $id, array $token): array
    {
        if ($platform === 'facebook') {
            return self::facebookProfile(self::request(self::metaGraph('facebook') . '/' . rawurlencode($id), [
                'fields' => 'id,name,username,picture.type(large),followers_count',
            ] + self::facebookProof($token['access']), $token['access']));
        }
        foreach (self::profiles($platform, $token, $id) as $profile) {
            if ($profile['id'] === $id) return $profile;
        }
        throw new SocialOAuthException('The platform no longer grants access to this account. Reconnect it.', 409);
    }

    private static function facebookPages(array $token, ?string $wantedId): array
    {
        $results = [];
        $url = self::metaGraph('facebook') . '/me/accounts';
        $params = ['fields' => 'id,access_token', 'limit' => 100] + self::facebookProof($token['access']);
        for ($i = 0; $i < 10; $i++) {
            $page = self::request($url, $params, $token['access']);
            foreach ($page['data'] ?? [] as $row) {
                if (empty($row['access_token']) || ($wantedId !== null && ($row['id'] ?? '') !== $wantedId)) continue;
                $pageToken = self::token($row + ['scope' => $token['scopes']], 'facebook');
                $results[] = ['profile' => self::profile('facebook', (string) $row['id'], $pageToken), 'token' => $pageToken];
                if ($wantedId !== null) return $results;
            }
            if (empty($page['paging']['next']) || empty($page['paging']['cursors']['after'])) return $results;
            $params['after'] = $page['paging']['cursors']['after'];
        }
        throw new SocialOAuthException('Too many Facebook Pages were authorized. Select fewer Pages and try again.', 422);
    }

    private static function facebookProof(string $token): array
    {
        return ['appsecret_proof' => hash_hmac('sha256', $token, self::setting('facebook', 'CLIENT_SECRET'))];
    }

    private static function facebookProfile(array $row): array
    {
        return self::normalize($row['id'] ?? null, $row['name'] ?? null, $row['username'] ?? null,
            $row['picture']['data']['url'] ?? null, $row['followers_count'] ?? null);
    }

    private static function profiles(string $platform, array $token, ?string $wantedId = null): array
    {
        $access = $token['access'];
        switch ($platform) {
            case 'instagram':
                $row = self::request(self::metaGraph('instagram') . '/me', ['fields' => 'user_id,name,username,profile_picture_url,followers_count,follows_count,media_count'], $access);
                return [self::normalize($row['user_id'] ?? $row['id'] ?? null, ($row['name'] ?? '') ?: ($row['username'] ?? null),
                    $row['username'] ?? null, $row['profile_picture_url'] ?? null, $row['followers_count'] ?? null,
                    $row['follows_count'] ?? null, $row['media_count'] ?? null)];
            case 'youtube':
                $profiles = [];
                $deadline = microtime(true) + ($wantedId === null ? 24 : 14);
                $params = ['part' => 'snippet,statistics', 'mine' => 'true', 'maxResults' => 50];
                for ($i = 0; $i < 10; $i++) {
                    $timeout = min(12000, (int) (($deadline - microtime(true)) * 1000));
                    if ($timeout < 1) throw new SocialOAuthException('The channel lookup timed out. Try again later.', 502);
                    $page = self::request('https://www.googleapis.com/youtube/v3/channels', $params, $access, timeoutMs: $timeout);
                    foreach ($page['items'] ?? [] as $row) {
                        if ($wantedId !== null && ($row['id'] ?? null) !== $wantedId) continue;
                        $snippet = $row['snippet'] ?? [];
                        $stats = $row['statistics'] ?? [];
                        $profile = self::normalize($row['id'] ?? null, $snippet['title'] ?? null, $snippet['customUrl'] ?? null,
                            $snippet['thumbnails']['medium']['url'] ?? $snippet['thumbnails']['default']['url'] ?? null,
                            !empty($stats['hiddenSubscriberCount']) ? null : ($stats['subscriberCount'] ?? null), null,
                            $stats['videoCount'] ?? null, $stats['viewCount'] ?? null);
                        if ($wantedId !== null) return [$profile];
                        $profiles[] = $profile;
                    }
                    if (empty($page['nextPageToken'])) return $profiles;
                    $params['pageToken'] = $page['nextPageToken'];
                }
                throw new SocialOAuthException('Too many YouTube channels were authorized.', 422);
            case 'tiktok':
                $scopes = preg_split('/[\s,]+/', $token['scopes']);
                $fields = ['open_id', 'display_name', 'avatar_url'];
                if (in_array('user.info.profile', $scopes, true)) $fields[] = 'username';
                if (in_array('user.info.stats', $scopes, true)) array_push($fields, 'follower_count', 'following_count', 'video_count');
                $data = self::request('https://open.tiktokapis.com/v2/user/info/', ['fields' => implode(',', $fields)], $access);
                $row = $data['data']['user'] ?? [];
                return [self::normalize($row['open_id'] ?? null, $row['display_name'] ?? null, $row['username'] ?? null,
                    $row['avatar_url'] ?? null, $row['follower_count'] ?? null, $row['following_count'] ?? null, $row['video_count'] ?? null)];
            case 'linkedin':
                $row = self::request('https://api.linkedin.com/v2/userinfo', [], $access);
                return [self::normalize($row['sub'] ?? null, $row['name'] ?? null, null, $row['picture'] ?? null)];
        }
        throw new SocialOAuthException('Unsupported platform.', 422);
    }

    private static function normalize(mixed $id, mixed $name, mixed $handle, mixed $avatar, mixed $followers = null, mixed $following = null, mixed $posts = null, mixed $videoViews = null): array
    {
        if ((!is_string($id) && !is_int($id)) || (string) $id === '' || strlen((string) $id) > 160 || !is_string($name) || trim($name) === '') {
            throw new SocialOAuthException('The platform did not return a usable account profile.', 502);
        }
        $count = static fn($n) => (is_int($n) || is_string($n)) && preg_match('/^\d+$/D', (string) $n) && strlen((string) $n) <= 18 ? (string) $n : null;
        return ['id' => (string) $id, 'name' => mb_substr($name, 0, 255),
            'handle' => is_string($handle) && $handle !== '' ? mb_substr($handle, 0, 255) : null,
            'avatar' => is_string($avatar) && str_starts_with($avatar, 'https://') && filter_var($avatar, FILTER_VALIDATE_URL) ? $avatar : null,
            'followers' => $count($followers), 'following' => $count($following),
            'posts' => ($n = $count($posts)) !== null && (int) $n <= 2147483647 ? $n : null,
            'video_views' => $count($videoViews)];
    }

    private static function token(array $data, string $platform, array $previous = []): array
    {
        $access = $data['access_token'] ?? null;
        if (!is_string($access) || $access === '') throw new SocialOAuthException('The platform did not issue an access token.', 502);
        $scopes = $data['scope'] ?? $data['scopes'] ?? ($platform === 'instagram' ? ($data['permissions'] ?? null) : null);
        if ($platform === 'linkedin' && is_string($scopes)) $scopes = urldecode($scopes);
        // Never infer a write grant from the scopes we requested. Refresh/exchange responses may omit scopes.
        $scopes ??= $previous['scopes'] ?? ($platform === 'tiktok' ? 'user.info.basic' : self::PROVIDERS[$platform][1]);
        return ['access' => $access, 'refresh' => $data['refresh_token'] ?? $previous['refresh'] ?? null,
            'expires' => (int) ($data['expires_in'] ?? 0) > 0 ? time() + (int) $data['expires_in'] : null,
            'scopes' => implode(in_array($platform, ['youtube', 'linkedin'], true) ? ' ' : ',', self::scopeList($scopes))];
    }

    private static function request(string $url, array $query = [], ?string $access = null, ?array $form = null, bool $multipart = false, int $timeoutMs = 12000): array
    {
        $curl = curl_init($url . ($query ? '?' . self::form($query) : ''));
        $headers = ['Accept: application/json'];
        if ($access !== null) $headers[] = 'Authorization: Bearer ' . $access;
        if ($form !== null && !$multipart) $headers[] = 'Content-Type: application/x-www-form-urlencoded';
        curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT_MS => min(4000, $timeoutMs), CURLOPT_TIMEOUT_MS => $timeoutMs,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_FOLLOWLOCATION => false, CURLOPT_HTTPHEADER => $headers]);
        if ($form !== null) curl_setopt_array($curl, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $multipart ? $form : self::form($form)]);
        if ($ca = getenv('SOCIAL_OAUTH_CA_BUNDLE')) curl_setopt($curl, CURLOPT_CAINFO, $ca);
        $raw = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        curl_close($curl);
        $data = is_string($raw) ? json_decode($raw, true, 512, JSON_BIGINT_AS_STRING) : null;
        if ($status === 429) throw new SocialOAuthException('The platform rate-limited this request. Try again later.', 429);
        $error = $data['error'] ?? null;
        $code = is_array($error) ? (string) ($error['code'] ?? '') : (string) $error;
        $reason = is_array($error) ? ($error['errors'][0]['reason'] ?? null) : null;
        if (in_array($reason ?? $code, ['quotaExceeded', 'rateLimitExceeded', 'rate_limit_exceeded', '4', '17', '32', '613'], true)) {
            throw new SocialOAuthException('The platform rate-limited this request. Try again later.', 429);
        }
        if ($status === 403 || in_array($code, ['scope_not_authorized', 'scope_permission_missed', 'insufficient_scope'], true)) {
            throw new SocialOAuthException('The platform did not grant the required permissions.', 422);
        }
        if ($status === 401 || in_array($code, ['190', 'invalid_grant', 'access_token_invalid', 'invalid_token', 'token_expired'], true)) {
            throw new SocialOAuthException('The platform rejected this authorization. Reconnect the account.', 409);
        }
        if ($status < 200 || $status >= 300 || !is_array($data) || ($code !== '' && $code !== 'ok')) {
            throw new SocialOAuthException('The platform request failed. Check the platform app settings or try again later.', 502);
        }
        return $data;
    }

    private static function form(array $params): string
    {
        return http_build_query($params, '', '&', PHP_QUERY_RFC3986);
    }

    private static function setting(string $platform, string $suffix): string
    {
        return trim(getenv(strtoupper($platform) . '_OAUTH_' . $suffix) ?: '');
    }

    private static function client(string $platform): array
    {
        return [$platform === 'tiktok' ? 'client_key' : 'client_id' => self::setting($platform, 'CLIENT_ID'),
            'client_secret' => self::setting($platform, 'CLIENT_SECRET')];
    }

    public static function browserCallbackUrl(string $platform): string
    {
        self::requireConfiguration($platform);
        return self::redirect($platform);
    }

    private static function redirect(string $platform): string
    {
        return rtrim(getenv('SOCIAL_OAUTH_APP_URL'), '/') . '/accounts/oauth/' . $platform;
    }

    private static function metaVersion(): string
    {
        return getenv('META_GRAPH_VERSION') ?: 'v23.0';
    }

    private static function metaGraph(string $platform): string
    {
        return ($platform === 'facebook' ? 'https://graph.facebook.com/' : 'https://graph.instagram.com/') . self::metaVersion();
    }

    private static function tokenUrl(string $platform): string
    {
        return match ($platform) {
            'instagram' => 'https://api.instagram.com/oauth/access_token',
            'youtube' => 'https://oauth2.googleapis.com/token',
            'tiktok' => 'https://open.tiktokapis.com/v2/oauth/token/',
            'linkedin' => 'https://www.linkedin.com/oauth/v2/accessToken',
        };
    }
}
