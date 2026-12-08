<?php

declare(strict_types=1);

require_once __DIR__ . '/../../services/SocialOAuthService.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') error_response('Method not allowed', 405);
if (!isset($oauthPlatform) || !in_array($oauthPlatform, SocialOAuthService::providers(), true)) error_response('Unsupported platform.', 422);
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');
$state = $_GET['state'] ?? null;
$code = $_GET['code'] ?? null;
if (!is_string($state) || !preg_match('/^[a-f0-9]{64}$/D', $state)) error_response('Invalid OAuth state.', 422);
if (isset($_GET['error'])) {
    $params = ['state' => $state, 'error' => 'authorization_denied'];
} else {
    if (!is_string($code) || trim($code) === '' || strlen($code) > 8192) error_response('Invalid authorization code.', 422);
    $params = ['state' => $state, 'code' => $code];
}
try {
    $url = SocialOAuthService::browserCallbackUrl($oauthPlatform);
    header('Location: ' . $url . '?' . http_build_query($params, '', '&', PHP_QUERY_RFC3986), true, 303);
    exit;
} catch (SocialOAuthException $error) {
    error_response($error->getMessage(), $error->getCode());
}
