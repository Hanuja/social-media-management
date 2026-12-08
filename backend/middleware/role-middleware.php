<?php
// Role-based access control helpers.

declare(strict_types=1);

require_once __DIR__ . '/auth-middleware.php';

function require_role(array $roles): array
{
    $admin = auth_required();
    if (!in_array($admin['role'], $roles, true)) {
        error_response('Insufficient permissions', 403);
    }
    return $admin;
}

// Roles: super_admin > admin > editor > viewer
function has_role(array $admin, array $roles): bool
{
    return in_array($admin['role'] ?? '', $roles, true);
}
