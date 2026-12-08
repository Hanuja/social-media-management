<?php
// Usage: php backend/database/migrate.php [--schema-only]

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$schemaOnly = in_array('--schema-only', $argv, true);
$root = dirname(__DIR__);
$envFile = $root . '/.env';
if (is_file($envFile)) {
    foreach (file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) continue;
        [$k, $v] = explode('=', $line, 2);
        $k = trim($k);
        $v = trim($v);
        if (!array_key_exists($k, $_ENV)) {
            $_ENV[$k] = $v;
            putenv("$k=$v");
        }
    }
}

require_once $root . '/helpers/response.php';
require_once $root . '/config/database.php';

$pdo = db();
$migrations = [
    $root . '/migrations/001_schema.sql',
    $root . '/migrations/003_social_oauth.sql',
    $root . '/migrations/004_post_management.sql',
    $root . '/migrations/005_admin_notifications.sql',
    $root . '/migrations/006_post_scheduling.sql',
    $root . '/migrations/007_engagement_inbox.sql',
    $root . '/migrations/008_admin_session_revocation.sql',
    $root . '/migrations/009_account_history.sql',
    $root . '/migrations/010_facebook_page_selection.sql',
    $root . '/migrations/011_trending_intelligence.sql',
    $root . '/migrations/012_detected_posts_management.sql',
    $root . '/migrations/013_real_hashtag_intelligence.sql',
];
if (!$schemaOnly) $migrations[] = $root . '/migrations/002_demo_seed.sql';

foreach ($migrations as $file) {
    if (!is_file($file)) {
        fwrite(STDERR, "Missing migration: $file\n");
        exit(1);
    }
    $sql = file_get_contents($file);
    $pdo->exec($sql);
    echo "Applied: " . basename($file) . "\n";
}

if ($schemaOnly) exit;

// Ensure demo admin password hash uses PHP's native bcrypt regardless of pgcrypto availability.
$hash = password_hash('admin123', PASSWORD_BCRYPT);
$stmt = $pdo->prepare('UPDATE admins SET password_hash = ? WHERE email = ?');
$stmt->execute([$hash, 'admin@demo.com']);

echo "Demo admin ready: admin@demo.com / admin123\n";
