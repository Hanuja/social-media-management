<?php

declare(strict_types=1);

require_once __DIR__ . '/SocialOAuthService.php';
require_once __DIR__ . '/../helpers/post-media.php';

final class PostProviderException extends RuntimeException
{
    public function __construct(string $message, public readonly bool $uncertain = false)
    {
        parent::__construct($message);
    }
}

final class PostProviderPublisher
{
    public const STATUS_PUBLISHED = 'published';
    public const STATUS_SUBMITTED = 'submitted';
    public const PUBLISH_SCOPES = SocialOAuthService::PUBLISH_SCOPES;
    // Each destination accepts at most one attachment. 'text' means no attachment.
    public const SUPPORTED_FORMATS = [
        'facebook' => ['text', 'image/jpeg', 'image/png', 'video/mp4'],
        'instagram' => ['image/jpeg', 'video/mp4'],
        'linkedin' => ['text', 'image/jpeg', 'image/png'],
        'youtube' => ['video/mp4', 'video/webm'],
    ];

    public static function validate(array $account, array $content, array $media): void
    {
        self::prepare($account, $content, $media);
    }

    /** @return array{status: 'published'|'submitted', external_id: string, external_url: ?string, message: ?string} */
    public static function deliver(array $account, #[\SensitiveParameter] string $access, array $content, array $media): array
    {
        [$platform, $id, $title, $text, $file] = self::prepare($account, $content, $media);
        self::checkAccess($access);
        return match ($platform) {
            'facebook' => self::facebook($id, $access, $title, $text, $file),
            'instagram' => self::instagram($id, $access, $text, $file),
            'linkedin' => self::linkedin($id, $access, $text, $file),
            'youtube' => self::youtube($id, $access, $title, $text, $file),
        };
    }

    /** Check a previously submitted container for this account; only call with a persisted pending ID.
     * Poll at most once per minute. Never use this to automatically retry an uncertain publish.
     */
    public static function continueInstagram(array $account, #[\SensitiveParameter] string $access, string $containerId): array
    {
        if (($account['platform'] ?? null) !== 'instagram') throw new PostProviderException('An Instagram account is required.');
        [, $id] = self::checkAccount($account);
        self::checkAccess($access);
        if (!preg_match('/^[0-9]{1,30}$/D', $containerId)) throw new PostProviderException('Invalid Instagram container ID.');
        return self::finishInstagram($id, $access, $containerId);
    }

    private static function checkAccount(array $account): array
    {
        $platform = $account['platform'] ?? '';
        if ($platform === 'tiktok') throw new PostProviderException('TikTok publishing is not supported. Export the media and post it manually in TikTok.');
        if (!is_string($platform) || !isset(self::SUPPORTED_FORMATS[$platform])) throw new PostProviderException('This platform is not supported for publishing.');
        if (!SocialOAuthService::publishingEnabled($platform)) throw new PostProviderException('Publishing is not enabled for this platform.');
        if (!function_exists('curl_init')) throw new PostProviderException('Publishing requires PHP cURL.');
        if ($platform === 'youtube' && !SocialOAuthService::youtubePublishingPolicyReady()) {
            throw new PostProviderException('YouTube uploads are disabled until the operator confirms upload policy and any applicable audit requirements.');
        }
        if (in_array($platform, ['facebook', 'instagram'], true)) self::metaVersion();
        if ($platform === 'facebook') self::facebookSecret();
        if ($platform === 'instagram') self::instagramMediaBase();

        $scopes = SocialOAuthService::scopeList($account['scopes'] ?? null);
        $required = match ($platform) {
            'facebook' => ['pages_show_list', 'pages_read_engagement'],
            'instagram' => ['instagram_business_basic'],
            'youtube' => ['https://www.googleapis.com/auth/youtube.readonly'],
            default => [],
        };
        $required[] = self::PUBLISH_SCOPES[$platform];
        if (array_diff($required, $scopes)) throw new PostProviderException('Reconnect this account and grant the required publishing permissions.');

        $id = $account['platform_account_id'] ?? '';
        if (is_int($id)) $id = (string) $id;
        $pattern = match ($platform) {
            'facebook', 'instagram' => '/^[0-9]{1,30}$/D',
            'linkedin' => '/^[A-Za-z0-9_-]{1,160}$/D',
            'youtube' => '/^UC[A-Za-z0-9_-]{22}$/D',
        };
        if (!is_string($id) || !preg_match($pattern, $id)) throw new PostProviderException('Reconnect this account; its provider account ID is invalid.');
        return [$platform, $id];
    }

    private static function checkAccess(#[\SensitiveParameter] string $access): void
    {
        if ($access === '' || preg_match('/[^\x21-\x7e]/', $access)) throw new PostProviderException('Reconnect this account; its stored authorization is not usable.');
    }

    private static function prepare(array $account, array $content, array $media): array
    {
        [$platform, $id] = self::checkAccount($account);
        if (!array_is_list($media) || count($media) > 1) throw new PostProviderException('This destination supports at most one attachment.');
        $entry = $media[0] ?? null;
        $format = !$media ? 'text' : (is_array($entry) ? ($entry['mime'] ?? '') : '');
        if (!in_array($format, self::SUPPORTED_FORMATS[$platform], true)) {
            throw new PostProviderException('Unsupported format for ' . ucfirst($platform) . '. Use: ' . implode(', ', self::SUPPORTED_FORMATS[$platform]) . '.');
        }
        $file = $media ? self::localMedia($entry) : null;
        if ($file !== null && in_array($platform, ['facebook', 'instagram'], true)
            && str_starts_with($format, 'image/') && $file['size'] > 8_000_000) {
            throw new PostProviderException('Use an image no larger than 8 MB for this destination.');
        }
        if ($platform === 'instagram' && $format === 'image/jpeg') {
            $dimensions = @getimagesize($file['path']);
            $ratio = $dimensions ? $dimensions[0] / max(1, $dimensions[1]) : 0;
            if ($ratio < 0.8 || $ratio > 1.91) throw new PostProviderException('Instagram images must have an aspect ratio between 4:5 and 1.91:1.');
        }

        $title = self::text($content, 'title');
        $caption = self::text($content, 'caption');
        $description = self::text($content, 'description');
        $location = self::text($content, 'location');
        $hasTitleField = $platform === 'youtube' || ($platform === 'facebook' && $format === 'video/mp4');
        $parts = array_values(array_unique(array_filter([$caption, $description], static fn($value) => $value !== '')));
        if (!$parts && !$hasTitleField && $title !== '') $parts[] = $title;
        $tags = [];
        foreach (['hashtags' => '#', 'mentions' => '@'] as $key => $prefix) {
            $values = $content[$key] ?? [];
            if (!is_array($values) || !array_is_list($values)) throw new PostProviderException('Post ' . $key . ' must be a list.');
            foreach ($values as $value) {
                $tag = ltrim(self::text(['tag' => $value], 'tag'), $prefix);
                if ($tag !== '') $tags[] = $prefix . $tag;
            }
        }
        if ($tags) $parts[] = implode(' ', array_unique($tags));
        // Free-form location and mentions are text, not provider place IDs or tagged users.
        if ($location !== '') $parts[] = 'Location: ' . $location;
        $text = implode("\n\n", $parts);
        if ($file === null && $text === '') throw new PostProviderException('Enter text for this destination.');
        $limit = match ($platform) { 'instagram' => 2200, 'linkedin' => 3000, 'youtube' => 5000, default => 63206 };
        $length = $platform === 'youtube' ? strlen($text) : mb_strlen($text, 'UTF-8');
        if ($length > $limit) throw new PostProviderException('The combined caption and description exceed this destination’s limit.');
        if ($platform === 'youtube' && ($title === '' || mb_strlen($title, 'UTF-8') > 100 || strpbrk($title . $text, '<>') !== false)) {
            throw new PostProviderException('YouTube requires a title of up to 100 characters; angle brackets are not allowed in the title or description.');
        }
        return [$platform, $id, $title, $text, $file];
    }

    private static function text(array $content, string $key): string
    {
        $value = $content[$key] ?? '';
        if (!is_string($value) || !mb_check_encoding($value, 'UTF-8') || preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/', $value)) {
            throw new PostProviderException('Post ' . $key . ' must be valid text.');
        }
        return trim($value);
    }

    private static function localMedia(array $entry): array
    {
        $url = $entry['url'] ?? '';
        if (!is_string($url) || !preg_match('~^/api/uploads/media\?file=([a-f0-9]{32}\.[a-z]+)$~D', $url, $match)) {
            throw new PostProviderException('Only media previously uploaded to this application can be published.');
        }
        $file = post_media_file($match[1]);
        // Resolve from the storage key, never open a caller-supplied path or URL.
        $root = realpath(__DIR__ . '/../uploads');
        $path = $file && !is_link($file['path']) ? realpath($file['path']) : false;
        if (!$path || $root === false || dirname($path) !== $root || !is_readable($path) || $file['mime'] !== $entry['mime']) {
            throw new PostProviderException('The uploaded attachment is missing or does not match its declared format.');
        }
        $size = @filesize($path);
        if (!$size || $size > POST_MEDIA_MAX_BYTES || (new finfo(FILEINFO_MIME_TYPE))->file($path) !== $file['mime']) {
            throw new PostProviderException('The attachment is empty, too large, or does not match its declared format.');
        }
        return ['path' => $path, 'mime' => $file['mime'], 'size' => $size, 'key' => $match[1]];
    }

    private static function metaVersion(): string
    {
        $version = getenv('META_GRAPH_VERSION') ?: 'v23.0';
        if (!preg_match('/^v[0-9]+\.[0-9]+$/D', $version)) throw new PostProviderException('The configured Meta Graph API version is invalid.');
        return $version;
    }

    private static function facebookSecret(): string
    {
        $secret = trim((string) getenv('FACEBOOK_OAUTH_CLIENT_SECRET'));
        if ($secret === '') throw new PostProviderException('Configure the Facebook app secret for Page publishing.');
        return $secret;
    }

    private static function facebook(string $page, #[\SensitiveParameter] string $access, string $title, string $text, ?array $file): array
    {
        $proof = ['appsecret_proof' => hash_hmac('sha256', $access, self::facebookSecret())];
        $version = self::metaVersion();
        $graph = 'https://graph.facebook.com/' . $version . '/' . $page;
        if ($file === null) {
            [$data] = self::request($graph . '/feed', $access, [200], self::form(['message' => $text] + $proof), publish: true);
            $id = self::requiredId($data['id'] ?? null, '/^[0-9]+_[0-9]+$/D', true);
            return self::result(self::STATUS_PUBLISHED, $id, 'https://www.facebook.com/' . $id);
        }

        // PHP cURL streams the multipart attachment from disk.
        $source = new CURLFile($file['path'], $file['mime'], $file['key']);
        if (str_starts_with($file['mime'], 'image/')) {
            [$data] = self::request($graph . '/photos', $access, [200], [
                'source' => $source, 'caption' => $text, 'published' => 'true',
            ] + $proof, publish: true, timeout: 90);
            $postId = $data['post_id'] ?? null;
            if (is_string($postId) && preg_match('/^[0-9]+_[0-9]+$/D', $postId)) {
                return self::result(self::STATUS_PUBLISHED, $postId, 'https://www.facebook.com/' . $postId);
            }
            $id = self::requiredId($data['id'] ?? null, '/^[0-9]+$/D', true);
            return self::result(self::STATUS_PUBLISHED, $id, 'https://www.facebook.com/photo/?fbid=' . $id);
        }

        $graphVideo = 'https://graph-video.facebook.com/' . $version . '/' . $page . '/videos';
        [$data] = self::request($graphVideo, $access, [200], [
            'source' => $source, 'title' => $title, 'description' => $text, 'published' => 'true',
        ] + $proof, publish: true, timeout: 120);
        $id = self::requiredId($data['id'] ?? null, '/^[0-9]+$/D', true);
        return self::result(self::STATUS_SUBMITTED, $id, null, 'Facebook accepted the video for processing; publication has not been confirmed.');
    }

    private static function instagramMediaBase(): string
    {
        $base = trim((string) getenv('INSTAGRAM_PUBLISH_MEDIA_BASE_URL'));
        $parts = parse_url($base);
        $host = strtolower($parts['host'] ?? '');
        if (!filter_var($base, FILTER_VALIDATE_URL) || ($parts['scheme'] ?? '') !== 'https'
            || isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || isset($parts['fragment'])
            || ($parts['port'] ?? 443) !== 443 || !preg_match('/\.[a-z][a-z0-9-]*$/D', $host)
            || preg_match('/\.(localhost|local|internal)$/D', $host)
            || !preg_match('~^/[a-zA-Z0-9/_-]+$~D', $parts['path'] ?? '')) {
            throw new PostProviderException('Configure a public HTTPS media endpoint for Instagram publishing.');
        }
        return $base;
    }

    private static function instagram(string $id, #[\SensitiveParameter] string $access, string $text, array $file): array
    {
        $url = self::instagramMediaBase() . '?file=' . rawurlencode($file['key']);
        $fields = $file['mime'] === 'image/jpeg' ? ['image_url' => $url] : ['media_type' => 'REELS', 'video_url' => $url];
        [$data] = self::request(self::instagramGraph() . '/' . $id . '/media', $access, [200], self::form($fields + ['caption' => $text]));
        $container = self::requiredId($data['id'] ?? null, '/^[0-9]{1,30}$/D', false);
        return self::finishInstagram($id, $access, $container);
    }

    private static function instagramGraph(): string
    {
        return 'https://graph.instagram.com/' . self::metaVersion();
    }

    private static function finishInstagram(string $id, #[\SensitiveParameter] string $access, string $container): array
    {
        $graph = self::instagramGraph();
        [$data] = self::request($graph . '/' . $container . '?fields=status_code', $access, [200]);
        switch ($data['status_code'] ?? null) {
            case 'IN_PROGRESS':
                return self::result(self::STATUS_SUBMITTED, $container, null, 'Instagram is processing the media container. It has not been published and will not publish automatically.');
            case 'ERROR':
            case 'EXPIRED':
                throw new PostProviderException('Instagram could not process the attachment or its media container expired. Check the file and public media endpoint.');
            case 'PUBLISHED':
                throw self::unconfirmed(true);
            case 'FINISHED':
                [$published] = self::request($graph . '/' . $id . '/media_publish', $access, [200], self::form(['creation_id' => $container]), publish: true);
                return self::result(self::STATUS_PUBLISHED, self::requiredId($published['id'] ?? null, '/^[0-9]{1,30}$/D', true));
            default:
                throw self::unconfirmed(false);
        }
    }

    private static function linkedin(string $id, #[\SensitiveParameter] string $access, string $text, ?array $file): array
    {
        $owner = 'urn:li:person:' . $id;
        $rest = ['X-Restli-Protocol-Version: 2.0.0'];
        $json = [...$rest, 'Content-Type: application/json'];
        $share = ['shareCommentary' => ['text' => $text], 'shareMediaCategory' => 'NONE'];
        if ($file !== null) {
            [$data] = self::request('https://api.linkedin.com/v2/assets?action=registerUpload', $access, [200], self::json([
                'registerUploadRequest' => [
                    'owner' => $owner, 'recipes' => ['urn:li:digitalmediaRecipe:feedshare-image'],
                    'serviceRelationships' => [['relationshipType' => 'OWNER', 'identifier' => 'urn:li:userGeneratedContent']],
                    'supportedUploadMechanism' => ['SYNCHRONOUS_UPLOAD'],
                ],
            ]), $json);
            $asset = self::requiredId($data['value']['asset'] ?? null, '/^urn:li:digitalmediaAsset:[A-Za-z0-9_-]+$/D', false);
            $upload = self::providerUploadUrl(
                $data['value']['uploadMechanism']['com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest']['uploadUrl'] ?? null,
                ['api.linkedin.com' => '~^/mediaUpload/[A-Za-z0-9_-]+/feedshare-uploadedImage/0$~D',
                 'www.linkedin.com' => '~^/dms-uploads/[A-Za-z0-9_-]+/feedshare-uploadedImage/0$~D']
            );
            if (!preg_match('/(?:\?|&)sync=1(?:&|$)/D', $upload)) throw new PostProviderException('LinkedIn did not offer a synchronous image upload; no post was sent.');
            self::upload($upload, $access, $file, [201], ['media-type-family: STILLIMAGE']);
            $share['shareMediaCategory'] = 'IMAGE';
            $share['media'] = [['status' => 'READY', 'media' => $asset]];
        }
        [, $headers] = self::request('https://api.linkedin.com/v2/ugcPosts', $access, [201], self::json([
            'author' => $owner, 'lifecycleState' => 'PUBLISHED',
            'specificContent' => ['com.linkedin.ugc.ShareContent' => $share],
            'visibility' => ['com.linkedin.ugc.MemberNetworkVisibility' => 'PUBLIC'],
        ]), $json, publish: true);
        $postId = self::requiredId(self::singleHeader($headers, 'x-restli-id'), '/^urn:li:(ugcPost|share):[0-9]+$/D', true);
        return self::result(self::STATUS_PUBLISHED, $postId, 'https://www.linkedin.com/feed/update/' . $postId . '/');
    }

    private static function youtube(string $channel, #[\SensitiveParameter] string $access, string $title, string $text, array $file): array
    {
        // videos.insert targets the channel represented by the token, not a caller-supplied channel_id.
        [$channels] = self::request('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true&maxResults=2', $access, [200]);
        $items = $channels['items'] ?? null;
        if (!is_array($items) || !array_is_list($items) || count($items) !== 1
            || ($items[0]['id'] ?? null) !== $channel || !empty($channels['nextPageToken'])) {
            throw new PostProviderException('Reconnect this account and select the intended YouTube channel.');
        }
        $path = '/upload/youtube/v3/videos';
        [, $headers] = self::request('https://www.googleapis.com' . $path . '?uploadType=resumable&part=snippet,status', $access, [200], self::json([
            'snippet' => ['title' => $title, 'description' => $text, 'categoryId' => '22'],
            'status' => ['privacyStatus' => 'private'],
        ]), ['Content-Type: application/json; charset=UTF-8', 'X-Upload-Content-Type: ' . $file['mime'], 'X-Upload-Content-Length: ' . $file['size']]);
        $upload = self::providerUploadUrl(self::singleHeader($headers, 'location'), [
            'www.googleapis.com' => '~^/upload/youtube/v3/videos$~D',
            'youtube.googleapis.com' => '~^/upload/youtube/v3/videos$~D',
        ]);
        if (!preg_match('/(?:\?|&)upload_id=[A-Za-z0-9_-]+(?:&|$)/D', $upload)) throw self::unconfirmed(false);
        // One streamed PUT to the resumable session. A 308 or lost final response is not success;
        // never start a fresh upload to try to recover from an unconfirmed final PUT.
        [$data] = self::upload($upload, $access, $file, [200, 201], [], true);
        $id = self::requiredId($data['id'] ?? null, '/^[A-Za-z0-9_-]{11}$/D', true);
        $status = $data['status']['uploadStatus'] ?? null;
        if (in_array($status, ['failed', 'rejected', 'deleted'], true)) throw new PostProviderException('YouTube rejected the video during upload or processing.');
        if (($data['status']['privacyStatus'] ?? null) !== 'private') throw self::unconfirmed(true);
        return self::result(self::STATUS_SUBMITTED, $id, null, 'YouTube accepted the private upload. Check YouTube Studio for processing and availability.');
    }

    /** Only documented provider URLs received from a trusted initialization response may be used for an upload. */
    private static function providerUploadUrl(#[\SensitiveParameter] mixed $url, array $routes): string
    {
        if (!is_string($url) || strlen($url) > 4096 || preg_match('~[\x00-\x20\x7f\\\\]~', $url)) throw self::unconfirmed(false);
        $parts = parse_url($url);
        $host = $parts['host'] ?? '';
        if (!filter_var($url, FILTER_VALIDATE_URL) || ($parts['scheme'] ?? '') !== 'https'
            || isset($parts['port']) || isset($parts['user']) || isset($parts['pass']) || isset($parts['fragment'])
            || !isset($routes[$host]) || !preg_match($routes[$host], $parts['path'] ?? '')) {
            throw self::unconfirmed(false);
        }
        return $url;
    }

    private static function upload(#[\SensitiveParameter] string $url, #[\SensitiveParameter] string $access, array $file, array $expected, array $headers, bool $publish = false): array
    {
        $stream = @fopen($file['path'], 'rb');
        if (!$stream) throw new PostProviderException('The uploaded attachment could not be opened.');
        try {
            $size = fstat($stream)['size'] ?? 0;
            if ($size !== $file['size']) throw new PostProviderException('The uploaded attachment changed before it could be sent.');
            return self::request($url, $access, $expected, null, [...$headers, 'Content-Type: ' . $file['mime'], 'Expect:'], $publish, 120, $stream, $size);
        } finally {
            fclose($stream);
        }
    }

    private static function request(
        #[\SensitiveParameter] string $url, #[\SensitiveParameter] string $access, array $expected,
        #[\SensitiveParameter] string|array|null $body = null, array $headers = [], bool $publish = false,
        int $timeout = 12, mixed $stream = null, int $size = 0
    ): array {
        $curl = curl_init($url);
        if (!$curl) throw new PostProviderException('Could not initialize the secure provider request.');
        $raw = '';
        $responseHeaders = [];
        $options = [
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => $timeout,
            CURLOPT_HTTPHEADER => ['Accept: application/json', 'Authorization: Bearer ' . $access, ...$headers],
            CURLOPT_HEADERFUNCTION => static function ($curl, string $line) use (&$responseHeaders): int {
                if (str_starts_with($line, 'HTTP/')) $responseHeaders = [];
                elseif (preg_match('/^(location|x-restli-id):([^\r\n]*)/i', $line, $match)) {
                    $responseHeaders[strtolower($match[1])][] = trim($match[2]);
                }
                return strlen($line);
            },
            CURLOPT_WRITEFUNCTION => static function ($curl, string $chunk) use (&$raw): int {
                if (strlen($raw) + strlen($chunk) > 1024 * 1024) return 0;
                $raw .= $chunk;
                return strlen($chunk);
            },
        ];
        if ($stream !== null) $options += [CURLOPT_UPLOAD => true, CURLOPT_INFILE => $stream, CURLOPT_INFILESIZE => $size];
        if ($body !== null) $options += [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body];
        if ($ca = getenv('SOCIAL_OAUTH_CA_BUNDLE')) $options[CURLOPT_CAINFO] = $ca;
        try {
            if (!curl_setopt_array($curl, $options)) throw new PostProviderException('Could not configure the secure provider request.');
            $ok = curl_exec($curl);
            $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        } finally {
            curl_close($curl);
        }

        $data = json_decode($raw, true, 512, JSON_BIGINT_AS_STRING);
        $error = $data['error'] ?? null;
        $code = is_array($error) ? (string) ($error['code'] ?? '') : '';
        if ($ok === false || in_array($status, [408, 499], true) || $status >= 500) throw self::unconfirmed($publish);
        if (in_array($status, [401, 403], true) || $code === '190') {
            throw new PostProviderException('The provider denied authorization. Check app access and reconnect this account with publishing permissions.');
        }
        if ($status === 429 || in_array($code, ['4', '17', '32', '613'], true)) throw new PostProviderException('The provider rate-limited this request.');
        if (($status >= 400 && $status < 500) || $error !== null) throw new PostProviderException('The provider rejected the request. Check the account, content and app permissions.');
        if (!in_array($status, $expected, true) || ($raw !== '' && !is_array($data))) throw self::unconfirmed($publish);
        return [$data ?? [], $responseHeaders];
    }

    private static function form(array $values): string
    {
        return http_build_query($values, '', '&', PHP_QUERY_RFC3986);
    }

    private static function json(array $values): string
    {
        return json_encode($values, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }

    private static function singleHeader(array $headers, string $key): ?string
    {
        return count($headers[$key] ?? []) === 1 ? $headers[$key][0] : null;
    }

    private static function requiredId(mixed $value, string $pattern, bool $publish): string
    {
        if (is_int($value)) $value = (string) $value;
        if (!is_string($value) || strlen($value) > 160 || !preg_match($pattern, $value)) throw self::unconfirmed($publish);
        return $value;
    }

    private static function unconfirmed(bool $publish): PostProviderException
    {
        return new PostProviderException($publish
            ? 'Publication could not be confirmed. Check the platform before posting again.'
            : 'The provider could not confirm an upload or status check. No publication request was sent.', $publish);
    }

    private static function result(string $status, string $id, ?string $url = null, ?string $message = null): array
    {
        return ['status' => $status, 'external_id' => $id, 'external_url' => $url, 'message' => $message];
    }
}
