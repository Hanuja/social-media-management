<?php
// GET /api/leaders/show?id=

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../middleware/validation.php';
require_once __DIR__ . '/../../models/TrackedLeader.php';

auth_required();

$id = input_int('id');
if (!$id) error_response('Validation failed', 422, ['id' => 'required']);

$leader = TrackedLeader::find($id);
if (!$leader) error_response('Leader not found', 404);

$stmt = db()->prepare(
    "SELECT keyword, is_active FROM tracked_keywords WHERE leader_id = ? ORDER BY keyword"
);
$stmt->execute([$id]);
$leader['keywords'] = $stmt->fetchAll();

$stmt = db()->prepare(
    "SELECT platform, COUNT(*) AS posts, COALESCE(SUM(likes+comments+shares),0) AS engagement
     FROM detected_public_posts WHERE leader_id = ? GROUP BY platform"
);
$stmt->execute([$id]);
$leader['platform_breakdown'] = $stmt->fetchAll();

success_response('Leader retrieved', $leader);
