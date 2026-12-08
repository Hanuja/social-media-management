<?php
// GET /api/hashtags — real hashtags extracted from collected posts.
// Query: range, platform, include_demo, q, category_id, language, trend, limit

declare(strict_types=1);

require_once __DIR__ . '/../../middleware/auth-middleware.php';
require_once __DIR__ . '/../../services/TrendingService.php';

auth_required();

$range = resolve_date_range();
$platform = input('platform') ?: null;
$includeDemo = in_array((string) input('include_demo', ''), ['1', 'true'], true);
$q = sanitize_string(input('q'), 180);
$categoryId = input_int('category_id') ?: null;
$language = in_array(input('language'), ['en', 'ta', 'si'], true) ? input('language') : null;
$trend = in_array(input('trend'), ['trending', 'rising', 'stable', 'declining', 'insufficient'], true) ? input('trend') : null;
$limit = max(1, min(200, input_int('limit') ?: 100));

success_response('Hashtags retrieved', [
    'hashtags' => TrendingService::hashtags($range, $platform, $includeDemo, $q ?: null, $limit, $categoryId, $language, $trend),
    'sample_size' => TrendingService::sampleSize($range, $platform, $includeDemo),
    'period' => ['from' => $range['from'], 'to' => $range['to'], 'label' => $range['label']],
    'include_demo' => $includeDemo,
    'trend_window' => 'Selected period vs the previous equivalent period. Trending ≥ +50%, Rising ≥ +15%, Declining ≤ −15%; fewer than 5 posts or a sample under 20 posts = Insufficient Data.',
]);