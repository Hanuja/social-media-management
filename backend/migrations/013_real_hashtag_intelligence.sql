-- 013: Real hashtag intelligence + engagement snapshots.
-- Idempotent: safe to re-run via migrate.php.

-- Daily hashtag usage snapshots from ACTUAL collected posts (trend classification source).
CREATE TABLE IF NOT EXISTS hashtag_trend_snapshots (
    id           SERIAL PRIMARY KEY,
    snapshot_day DATE NOT NULL,
    hashtag      VARCHAR(180) NOT NULL,
    platform     VARCHAR(40) NOT NULL DEFAULT 'all',
    posts        INT NOT NULL DEFAULT 0,
    engagement   BIGINT NOT NULL DEFAULT 0,
    sample_size  INT NOT NULL DEFAULT 0,
    include_demo BOOLEAN NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (snapshot_day, hashtag, platform, include_demo)
);
CREATE INDEX IF NOT EXISTS idx_hashtag_trend_day ON hashtag_trend_snapshots (hashtag, snapshot_day DESC);

-- Hashtag -> issue sector links. 'auto' derived from collected posts, 'admin' = manual correction.
CREATE TABLE IF NOT EXISTS hashtag_sector_matches (
    id          SERIAL PRIMARY KEY,
    hashtag     VARCHAR(180) NOT NULL,
    category_id INT NOT NULL REFERENCES issue_categories(id) ON DELETE CASCADE,
    matched_via VARCHAR(20) NOT NULL DEFAULT 'auto',
    posts       INT NOT NULL DEFAULT 0,
    created_by  INT REFERENCES admins(id) ON DELETE SET NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (hashtag, category_id)
);

-- Generator history: extend existing table instead of duplicating it.
ALTER TABLE ai_generated_hashtags ADD COLUMN IF NOT EXISTS content TEXT;
ALTER TABLE ai_generated_hashtags ADD COLUMN IF NOT EXISTS title VARCHAR(255);
ALTER TABLE ai_generated_hashtags ADD COLUMN IF NOT EXISTS platform VARCHAR(40);
ALTER TABLE ai_generated_hashtags ADD COLUMN IF NOT EXISTS keywords JSONB NOT NULL DEFAULT '[]';
ALTER TABLE ai_generated_hashtags ADD COLUMN IF NOT EXISTS selected JSONB NOT NULL DEFAULT '[]';
ALTER TABLE ai_generated_hashtags ADD COLUMN IF NOT EXISTS detected_category_id INT REFERENCES issue_categories(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS hashtag_saved_collections (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(160) NOT NULL,
    generation_id INT REFERENCES ai_generated_hashtags(id) ON DELETE SET NULL,
    created_by    INT REFERENCES admins(id) ON DELETE SET NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS hashtag_saved_collection_items (
    id            SERIAL PRIMARY KEY,
    collection_id INT NOT NULL REFERENCES hashtag_saved_collections(id) ON DELETE CASCADE,
    hashtag       VARCHAR(180) NOT NULL,
    language      VARCHAR(10),
    source_type   VARCHAR(20) NOT NULL DEFAULT 'generated',
    UNIQUE (collection_id, hashtag)
);

-- Published-post metrics: unavailable metrics must stay NULL, never invented zeros.
ALTER TABLE published_posts ALTER COLUMN likes DROP NOT NULL;
ALTER TABLE published_posts ALTER COLUMN comments DROP NOT NULL;
ALTER TABLE published_posts ALTER COLUMN shares DROP NOT NULL;
ALTER TABLE published_posts ALTER COLUMN likes DROP DEFAULT;
ALTER TABLE published_posts ALTER COLUMN comments DROP DEFAULT;
ALTER TABLE published_posts ALTER COLUMN shares DROP DEFAULT;
ALTER TABLE published_posts ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ;
ALTER TABLE published_posts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS uq_published_posts_external
    ON published_posts (platform, external_post_id)
    WHERE external_post_id IS NOT NULL AND NOT is_demo;

ALTER TABLE post_analytics ALTER COLUMN likes DROP NOT NULL;
ALTER TABLE post_analytics ALTER COLUMN comments DROP NOT NULL;
ALTER TABLE post_analytics ALTER COLUMN shares DROP NOT NULL;
ALTER TABLE post_analytics ALTER COLUMN likes DROP DEFAULT;
ALTER TABLE post_analytics ALTER COLUMN comments DROP DEFAULT;
ALTER TABLE post_analytics ALTER COLUMN shares DROP DEFAULT;
-- Keep only the newest snapshot per post/day/interval before enforcing uniqueness.
DELETE FROM post_analytics a USING post_analytics b
WHERE a.published_post_id = b.published_post_id
  AND a.snapshot_date = b.snapshot_date
  AND COALESCE(a.interval_label, '') = COALESCE(b.interval_label, '')
  AND a.id < b.id;
CREATE UNIQUE INDEX IF NOT EXISTS uq_post_analytics_snapshot
    ON post_analytics (published_post_id, snapshot_date, COALESCE(interval_label, ''));

-- Monitoring configuration + engagement benchmarks (key/value, reused by settings UI).
INSERT INTO app_settings (key, value) VALUES
    ('monitoring_enabled', '1'),
    ('monitoring_frequency_minutes', '60'),
    ('monitoring_platforms', '["facebook","instagram","youtube"]'),
    ('monitoring_category_ids', '[]'),
    ('engagement_benchmark_high', '5'),
    ('engagement_benchmark_low', '1')
ON CONFLICT (key) DO NOTHING;

-- Backfill daily hashtag snapshots from already-collected posts (real history, no invention).
INSERT INTO hashtag_trend_snapshots (snapshot_day, hashtag, platform, posts, engagement, sample_size, include_demo)
WITH tags AS (
    SELECT DISTINCT d.id, d.detected_at::date AS day, lower(m[1]) AS tag, d.data_status
    FROM detected_public_posts d
    CROSS JOIN LATERAL regexp_matches(d.content, '#([^\s[:punct:]]+)', 'g') AS m
)
SELECT t.day, t.tag, 'all', COUNT(*),
       COALESCE(SUM(COALESCE(d.likes, 0) + COALESCE(d.comments, 0) + COALESCE(d.shares, 0)), 0),
       COUNT(*), FALSE
FROM tags t JOIN detected_public_posts d ON d.id = t.id
WHERE t.data_status <> 'demo'
GROUP BY t.day, t.tag
ON CONFLICT (snapshot_day, hashtag, platform, include_demo) DO NOTHING;

INSERT INTO hashtag_trend_snapshots (snapshot_day, hashtag, platform, posts, engagement, sample_size, include_demo)
WITH tags AS (
    SELECT DISTINCT d.id, d.detected_at::date AS day, lower(m[1]) AS tag
    FROM detected_public_posts d
    CROSS JOIN LATERAL regexp_matches(d.content, '#([^\s[:punct:]]+)', 'g') AS m
)
SELECT t.day, t.tag, 'all', COUNT(*),
       COALESCE(SUM(COALESCE(d.likes, 0) + COALESCE(d.comments, 0) + COALESCE(d.shares, 0)), 0),
       COUNT(*), TRUE
FROM tags t JOIN detected_public_posts d ON d.id = t.id
GROUP BY t.day, t.tag
ON CONFLICT (snapshot_day, hashtag, platform, include_demo) DO NOTHING;

-- Backfill automatic hashtag -> sector links from collected post matches.
INSERT INTO hashtag_sector_matches (hashtag, category_id, matched_via, posts)
SELECT hm.hashtag, cm.category_id, 'auto', COUNT(DISTINCT hm.post_id)
FROM post_hashtag_matches hm
JOIN post_category_matches cm ON cm.post_id = hm.post_id
GROUP BY hm.hashtag, cm.category_id
ON CONFLICT (hashtag, category_id) DO NOTHING;

INSERT INTO hashtag_sector_matches (hashtag, category_id, matched_via, posts)
SELECT hm.hashtag, d.category_id, 'auto', COUNT(DISTINCT hm.post_id)
FROM post_hashtag_matches hm
JOIN detected_public_posts d ON d.id = hm.post_id
WHERE d.category_id IS NOT NULL
GROUP BY hm.hashtag, d.category_id
ON CONFLICT (hashtag, category_id) DO NOTHING;