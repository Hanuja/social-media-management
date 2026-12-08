<?php

declare(strict_types=1);

require_once __DIR__ . '/../../helpers/response.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);
error_response('Password recovery by email is unavailable. Contact a workspace administrator.', 503);
