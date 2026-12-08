<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/SocialAccountConnection.php';

$admin = require_role(['super_admin', 'admin']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);
$after = filter_var(input('after', 0), FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 2147483647]]);
if ($after === false) error_response('Invalid account cursor.', 422);
header('Cache-Control: no-store');
success_response('Sync batch processed', SocialAccountConnection::syncAll((int) $admin['id'], $after));
