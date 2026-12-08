<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/SocialAccountConnection.php';

$admin = require_role(['super_admin', 'admin']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);

$selection = input('selection');
$pageIds = input('page_ids');
if (!is_string($selection) || !preg_match('/^[a-f0-9]{64}$/D', $selection)
    || !is_array($pageIds) || !array_is_list($pageIds) || count($pageIds) > 1000) {
    error_response('Invalid Facebook Page selection.', 422);
}
foreach ($pageIds as $id) {
    if (!is_string($id) || !preg_match('/^[0-9]{1,30}$/D', $id)) error_response('Invalid Facebook Page ID.', 422);
}
if (count(array_unique($pageIds)) !== count($pageIds)) error_response('Select each Facebook Page only once.', 422);

header('Cache-Control: no-store');
try {
    $count = SocialAccountConnection::selectFacebookPages((int) $admin['id'], $selection, $pageIds);
    success_response($pageIds ? 'Facebook Pages connected' : 'Facebook Page selection canceled', ['count' => $count]);
} catch (SocialOAuthException $error) {
    error_response($error->getMessage(), $error->getCode());
}
