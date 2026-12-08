<?php
// PDO PostgreSQL connection. Credentials come from environment variables only.

declare(strict_types=1);

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;

    $host = getenv('DB_HOST') ?: 'localhost';
    $port = getenv('DB_PORT') ?: '5432';
    $name = getenv('DB_NAME') ?: 'political_monitor';
    $user = getenv('DB_USER') ?: 'postgres';
    $pass = getenv('DB_PASS') ?: '';

    $dsn = "pgsql:host=$host;port=$port;dbname=$name";
    try {
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
        $pdo->exec("SET TIME ZONE 'Asia/Colombo'");
    } catch (PDOException $e) {
        error_log('DB connection failed: ' . $e->getMessage());
        $isDev = getenv('APP_ENV') === 'development';
        $detail = $isDev ? 'Database connection failed: ' . $e->getMessage() : 'Database connection failed';
        json_response(500, $detail, null, ['message' => $detail]);
    }
    return $pdo;
}
