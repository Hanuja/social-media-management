<?php
// GET /api/hashtags/platforms — hashtag usage distribution by source platform.

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
$args = [];
$scope = TrendingService::scope($range, $platform, $includeDemo, $args);
$stmt = db()->prepare(
    "SELECT d.platform, COUNT(DISTINCT hm.hashtag) AS hashtags, COUNT(DISTINCT hm.post_id) AS posts
     FROM detected_public_posts d JOIN post_hashtag_matches hm ON hm.post_id = d.id
     WHERE $scope GROUP BY d.platform ORDER BY posts DESC"
);
$stmt->execute($args);
success_response('Hashtag platform distribution retrieved', [
    'platforms' => $stmt->fetchAll(),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);