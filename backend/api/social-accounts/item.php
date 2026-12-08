<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/SocialAccountConnection.php';

$admin = auth_required();
$method = $_SERVER['REQUEST_METHOD'];
if ($method !== 'GET' && $method !== 'DELETE') error_response('Method not allowed', 405);
if ($method === 'DELETE') require_role(['super_admin', 'admin']);
$id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2147483647]]);
if (!$id) error_response('Invalid account ID.', 422);
header('Cache-Control: no-store');
if ($method === 'GET') {
    $account = SocialAccount::profile($id);
    if (!$account) error_response('Account not found.', 404);
    success_response('Account details retrieved', ['account' => $account] + SocialAccount::history($id, $account['is_demo']));
}
try {
    SocialAccountConnection::disconnect((int) $admin['id'], $id);
    success_response('Account disconnected');
} catch (SocialOAuthException $error) {
    error_response($error->getMessage(), $error->getCode());
}
