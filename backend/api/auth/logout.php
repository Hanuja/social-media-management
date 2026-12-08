<?php

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_response('Method not allowed', 405);
$admin = auth_required();
$token = bearer_token();
$expires = jwt_decode($token)['exp'] ?? time();
$pdo = db();
$pdo->exec('DELETE FROM revoked_admin_sessions WHERE expires_at <= NOW()');
$stmt = $pdo->prepare('INSERT INTO revoked_admin_sessions (token_hash, expires_at) VALUES (?, to_timestamp(?)) ON CONFLICT DO NOTHING');
$stmt->execute([hash('sha256', $token), $expires]);
ActivityLog::log((int) $admin['id'], 'auth.logout', 'admin', (int) $admin['id'], 'Admin logged out');

success_response('Logged out successfully');
