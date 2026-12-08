<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/PostPublishingService.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);
$admin = auth_required();
if (!in_array($admin['role'], ['admin', 'super_admin'], true)) error_response('Forbidden', 403);

$id = input_int('id');
if (!$id || $id < 1 || $id > 2147483647) error_response('A valid post ID is required.', 422);
$accountIds = input('account_ids');
if (!is_array($accountIds) || !array_is_list($accountIds) || !$accountIds || count($accountIds) > 20) {
    error_response('Choose the destination accounts to publish to.', 422);
}
foreach ($accountIds as $accountId) {
    if (!is_int($accountId) || $accountId < 1) error_response('Invalid destination account ID.', 422);
}

$continueInstagram = input('continue_instagram', false);
if (!is_bool($continueInstagram) || ($continueInstagram && count($accountIds) !== 1)) {
    error_response('Choose one submitted Instagram destination to continue.', 422);
}

set_time_limit(300);
try {
    success_response('Publishing attempt completed.', PostPublishingService::publish($id, (int) $admin['id'], array_unique($accountIds), $continueInstagram));
} catch (DomainException $error) {
    error_response($error->getMessage(), $error->getCode());
}
