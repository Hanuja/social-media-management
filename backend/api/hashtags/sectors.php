<?php
// /api/hashtags/sectors
// GET  — hashtag counts per issue sector (from real collected matches).
// POST — admin sector correction {hashtag, category_id}.
// DELETE — remove an admin correction (?hashtag=&category_id=).

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/role-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';
require_once __DIR__ . '/../../models/ActivityLog.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    auth_required();
    $rows = db()->query(
        'SELECT hm.category_id, c.slug, c.name_en, c.name_ta, c.name_si,
                COUNT(*) AS hashtags, COALESCE(SUM(hm.posts), 0) AS posts,
                COUNT(*) FILTER (WHERE hm.matched_via = \'admin\') AS admin_corrections
         FROM hashtag_sector_matches hm JOIN issue_categories c ON c.id = hm.category_id
         GROUP BY hm.category_id, c.slug, c.name_en, c.name_ta, c.name_si
         ORDER BY posts DESC, c.sort_order'
    )->fetchAll();
    success_response('Hashtag sectors retrieved', [
        'sectors' => $rows,
        'categories' => db()->query('SELECT id, slug, name_en, name_ta, name_si FROM issue_categories ORDER BY sort_order, id')->fetchAll(),
    ]);
}

$admin = require_role(['super_admin', 'admin', 'editor']);
$tag = TrendingService::validTag(sanitize_string(input('hashtag'), 180));
$categoryId = input_int('category_id');
if (!$categoryId) error_response('category_id is required.', 422);
$stmt = db()->prepare('SELECT id FROM issue_categories WHERE id = ?');
$stmt->execute([$categoryId]);
if (!$stmt->fetchColumn()) error_response('Category not found.', 422);

if ($method === 'POST') {
    db()->prepare(
        'INSERT INTO hashtag_sector_matches (hashtag, category_id, matched_via, posts, created_by)
         VALUES (?, ?, \'admin\', 0, ?)
         ON CONFLICT (hashtag, category_id)
         DO UPDATE SET matched_via = \'admin\', created_by = EXCLUDED.created_by, updated_at = NOW()'
    )->execute([$tag, $categoryId, (int) $admin['id']]);
    ActivityLog::log((int) $admin['id'], 'hashtag.sector_correct', 'hashtag', null, "#$tag → category $categoryId");
    success_response('Sector correction saved', ['hashtag' => $tag, 'category_id' => $categoryId, 'matched_via' => 'admin']);
}

if ($method === 'DELETE') {
    $del = db()->prepare('DELETE FROM hashtag_sector_matches WHERE hashtag = ? AND category_id = ? AND matched_via = \'admin\'');
    $del->execute([$tag, $categoryId]);
    if ($del->rowCount() === 0) error_response('No admin correction found for this hashtag/sector.', 404);
    ActivityLog::log((int) $admin['id'], 'hashtag.sector_correction_delete', 'hashtag', null, "#$tag / category $categoryId");
    success_response('Sector correction removed', null);
}

error_response('Method not allowed', 405);