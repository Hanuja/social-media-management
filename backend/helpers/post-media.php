<?php

declare(strict_types=1);

const POST_MEDIA_TYPES = [
    'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/gif' => 'gif',
    'image/webp' => 'webp', 'video/mp4' => 'mp4', 'video/webm' => 'webm',
];
const POST_MEDIA_MAX_BYTES = 50 * 1024 * 1024;

function post_media_file(string $name): ?array
{
    if (!preg_match('/^[a-f0-9]{32}\.(jpg|png|gif|webp|mp4|webm)$/D', $name, $match)) return null;
    $path = __DIR__ . '/../uploads/' . $name;
    if (!is_file($path) || is_link($path)) return null;
    return ['path' => $path, 'mime' => array_search($match[1], POST_MEDIA_TYPES, true)];
}

function post_media_from_url(string $url): ?array
{
    $prefix = '/api/uploads/media?file=';
    if (!str_starts_with($url, $prefix)) return null;
    return post_media_file(substr($url, strlen($prefix)));
}
