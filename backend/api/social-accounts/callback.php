<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/SocialAccountConnection.php';

$admin = require_role(['super_admin', 'admin']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);

$platform = input('platform');
$state = input('state');
$code = input('code');
if (!is_string($platform) || !in_array($platform, SocialOAuthService::providers(), true)
    || !is_string($state) || !preg_match('/^[a-f0-9]{64}$/D', $state)
    || !is_string($code) || $code === '' || strlen($code) > 8192) {
    error_response('Invalid OAuth callback.', 422);
}

header('Cache-Control: no-store');
try {
    $result = SocialAccountConnection::complete((int) $admin['id'], $platform, $state, $code);
    success_response(isset($result['selection']) ? 'Choose Facebook Pages' : 'OAuth authorization completed', $result);
} catch (SocialOAuthException $error) {
    error_response($error->getMessage(), $error->getCode());
}
