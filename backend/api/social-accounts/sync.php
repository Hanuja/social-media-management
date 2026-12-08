<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/SocialAccountConnection.php';

$admin = require_role(['super_admin', 'admin']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);

$id = filter_var($_GET['id'] ?? input('id'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2147483647]]);
if (!$id) error_response('Invalid account ID.', 422);
try {
    $time = SocialAccountConnection::sync((int) $admin['id'], $id);
    success_response('Account profile synchronized', ['last_synced_at' => $time]);
} catch (SocialOAuthException $error) {
    error_response($error->getMessage(), $error->getCode());
}
