<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../helpers/post-media.php';
require_once __DIR__ . '/../../helpers/rate-limit.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$admin = require_role(['super_admin', 'admin', 'editor']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);
if (!rate_limit('upload', 30, 300)) error_response('Too many uploads. Try again later.', 429);

$file = $_FILES['file'] ?? null;
$error = $file['error'] ?? UPLOAD_ERR_NO_FILE;
if (in_array($error, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > POST_MEDIA_MAX_BYTES + 1024 * 1024) {
    error_response('File exceeds the upload size limit (up to 50 MB).', 413);
}
if ($error !== UPLOAD_ERR_OK || $file['size'] < 1) error_response('Choose a non-empty image or video.', 422);
if ($file['size'] > POST_MEDIA_MAX_BYTES) error_response('File too large (max 50 MB).', 413);

$mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
if (!isset(POST_MEDIA_TYPES[$mime])) error_response('Use JPEG, PNG, GIF, WebP, MP4 or WebM.', 422);
if (str_starts_with($mime, 'image/') && getimagesize($file['tmp_name']) === false) error_response('The image file is invalid.', 422);

$filename = bin2hex(random_bytes(16)) . '.' . POST_MEDIA_TYPES[$mime];
if (!move_uploaded_file($file['tmp_name'], __DIR__ . '/../../uploads/' . $filename)) error_response('Unable to store file.', 500);
$name = mb_scrub(basename(str_replace('\\', '/', $file['name'])), 'UTF-8');
$name = mb_substr(preg_replace('/[\x00-\x1F\x7F]/u', '', $name), 0, 255) ?: $filename;
ActivityLog::log((int) $admin['id'], 'media.upload', 'upload', null, 'Uploaded post media');

success_response('File uploaded', ['url' => '/api/uploads/media?file=' . $filename, 'mime' => $mime, 'size' => $file['size'], 'name' => $name], 201);
