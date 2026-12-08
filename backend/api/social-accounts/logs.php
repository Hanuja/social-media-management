<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/SocialAccount.php';

auth_required();
if ($_SERVER['REQUEST_METHOD'] !== 'GET') error_response('Method not allowed', 405);
$id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2147483647]]);
if (!$id) error_response('Invalid account ID.', 422);
if (!SocialAccount::profile($id)) error_response('Account not found.', 404);
$page = filter_var(input('page', 1), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 1000000]]);
$limit = filter_var(input('limit', 20), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 100]]);
if (!$page || !$limit) error_response('Invalid pagination.', 422);
$offset = ($page - 1) * $limit;
header('Cache-Control: no-store');
success_response('Account sync history retrieved', SocialAccount::syncLogs($id, $limit, $offset) + ['page' => $page, 'limit' => $limit]);
