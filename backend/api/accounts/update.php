<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/SocialAccountConnection.php';

$admin = require_role(['super_admin', 'admin']);
if (!in_array($_SERVER['REQUEST_METHOD'], ['POST', 'PATCH'], true)) error_response('Method not allowed', 405);
if (input('status') !== 'disconnected') error_response('Account profiles and connection status are managed through OAuth.', 422);
$id = input_int('id');
if (!$id || $id < 1) error_response('Invalid account ID.', 422);
try {
    SocialAccountConnection::disconnect((int) $admin['id'], $id);
    success_response('Account disconnected');
} catch (SocialOAuthException $error) {
    error_response($error->getMessage(), $error->getCode());
}
