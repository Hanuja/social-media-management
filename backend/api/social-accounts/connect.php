<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/SocialAccountConnection.php';

$admin = require_role(['super_admin', 'admin']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);

$platform = $oauthPlatform ?? input('platform');
$id = input_int('account_id');
if (!is_string($platform) || !in_array($platform, SocialOAuthService::providers(), true)) error_response('Unsupported platform.', 422);
if (input('account_id') !== null && ($id === null || $id <= 0 || $id > 2147483647)) error_response('Invalid account ID.', 422);

header('Cache-Control: no-store');
try {
    success_response('OAuth authorization started', SocialAccountConnection::start((int) $admin['id'], $platform, $id));
} catch (SocialOAuthException $error) {
    error_response($error->getMessage(), $error->getCode());
}
