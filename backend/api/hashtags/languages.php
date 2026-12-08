<?php
// GET /api/hashtags/languages — hashtag usage distribution by script language (en/ta/si).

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
    "SELECT hm.hashtag, COUNT(DISTINCT hm.post_id) AS posts
     FROM detected_public_posts d JOIN post_hashtag_matches hm ON hm.post_id = d.id
     WHERE $scope GROUP BY hm.hashtag"
);
$stmt->execute($args);
$dist = ['en' => ['language' => 'en', 'hashtags' => 0, 'posts' => 0], 'ta' => ['language' => 'ta', 'hashtags' => 0, 'posts' => 0], 'si' => ['language' => 'si', 'hashtags' => 0, 'posts' => 0]];
foreach ($stmt->fetchAll() as $row) {
    $lang = TrendingService::tagLanguage($row['hashtag']);
    $dist[$lang]['hashtags']++;
    $dist[$lang]['posts'] += (int) $row['posts'];
}
success_response('Hashtag language distribution retrieved', [
    'languages' => array_values($dist),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
]);