<?php

declare(strict_types=1);

require_once __DIR__ . '/../../helpers/post-media.php';

$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET', 'HEAD'], true)) error_response('Method not allowed', 405);
$name = $_GET['file'] ?? null;
$media = is_string($name) ? post_media_file($name) : null;
if (!$media || !($stream = fopen($media['path'], 'rb'))) error_response('Media not found', 404);

$size = fstat($stream)['size'];
$start = 0;
$end = $size - 1;
$range = $_SERVER['HTTP_RANGE'] ?? '';
header('Accept-Ranges: bytes');
if ($range !== '') {
    if (!preg_match('/^bytes=(\d{0,18})-(\d{0,18})$/D', $range, $match) || ($match[1] === '' && $match[2] === '')) {
        header("Content-Range: bytes */$size");
        http_response_code(416);
        exit;
    }
    if ($match[1] === '') {
        $start = max(0, $size - (int) $match[2]);
    } else {
        $start = (int) $match[1];
        if ($match[2] !== '') $end = min($end, (int) $match[2]);
    }
    if ($start > $end || $start >= $size) {
        header("Content-Range: bytes */$size");
        http_response_code(416);
        exit;
    }
    http_response_code(206);
    header("Content-Range: bytes $start-$end/$size");
}

$remaining = $end - $start + 1;
header('Content-Type: ' . $media['mime']);
header('X-Content-Type-Options: nosniff');
header('Content-Disposition: inline');
header('Cache-Control: private, max-age=3600');
header('Content-Length: ' . $remaining);
if ($method === 'HEAD') exit;
fseek($stream, $start);
while ($remaining > 0 && !feof($stream)) {
    $chunk = fread($stream, min($remaining, 65536));
    if ($chunk === false || $chunk === '') break;
    echo $chunk;
    $remaining -= strlen($chunk);
}
fclose($stream);
