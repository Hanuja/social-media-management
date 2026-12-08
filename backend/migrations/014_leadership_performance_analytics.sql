BEGIN;

-- =====================================================
-- LEADERSHIP PERFORMANCE ANALYTICS MODULE
-- =====================================================

-- 1. Provinces Table (for Northern and Eastern Provinces)
CREATE TABLE IF NOT EXISTS provinces (
    id          SERIAL PRIMARY KEY,
    slug        VARCHAR(60) NOT NULL UNIQUE,
    name_en     VARCHAR(80) NOT NULL,
    name_ta     VARCHAR(120) NOT NULL,
    name_si     VARCHAR(120) NOT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insert only Northern and Eastern Provinces as specified
INSERT INTO provinces (slug, name_en, name_ta, name_si, is_active) VALUES
    ('northern', 'Northern Province', 'வட மாகாணம்', 'උතුරු පළාත', TRUE),
    ('eastern', 'Eastern Province', 'கிழக்கு மாகாணம்', 'නැගෙනහිර පළාත', TRUE)
ON CONFLICT (slug) DO NOTHING;

-- 2. Update Districts Table to reference Provinces
ALTER TABLE districts ADD COLUMN IF NOT EXISTS province_id INT REFERENCES provinces(id) ON DELETE SET NULL;

-- Update district records to link to provinces
UPDATE districts SET province_id = (SELECT id FROM provinces WHERE slug = 'northern') WHERE province = 'Northern';
UPDATE districts SET province_id = (SELECT id FROM provinces WHERE slug = 'eastern') WHERE province = 'Eastern';

-- Create index for province_id
CREATE INDEX IF NOT EXISTS idx_districts_province ON districts(province_id);

-- 3. Extend Tracked Leaders Table with Province and District
ALTER TABLE tracked_leaders ADD COLUMN IF NOT EXISTS province_id INT REFERENCES provinces(id) ON DELETE SET NULL;
ALTER TABLE tracked_leaders ADD COLUMN IF NOT EXISTS district_id INT REFERENCES districts(id) ON DELETE SET NULL;
ALTER TABLE tracked_leaders ADD COLUMN IF NOT EXISTS political_organization VARCHAR(160);
ALTER TABLE tracked_leaders ADD COLUMN IF NOT EXISTS designation VARCHAR(160);
ALTER TABLE tracked_leaders ADD COLUMN IF NOT EXISTS monitoring_status VARCHAR(40) NOT NULL DEFAULT 'active';
ALTER TABLE tracked_leaders ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Create indexes for leader performance queries
CREATE INDEX IF NOT EXISTS idx_tracked_leaders_province ON tracked_leaders(province_id);
CREATE INDEX IF NOT EXISTS idx_tracked_leaders_district ON tracked_leaders(district_id);
CREATE INDEX IF NOT EXISTS idx_tracked_leaders_status ON tracked_leaders(monitoring_status);
CREATE INDEX IF NOT EXISTS idx_tracked_leaders_organization ON tracked_leaders(political_organization);

-- 4. Leader Post Mentions Table (tracks public posts mentioning leaders)
CREATE TABLE IF NOT EXISTS leader_post_mentions (
    id              SERIAL PRIMARY KEY,
    leader_id       INT NOT NULL REFERENCES tracked_leaders(id) ON DELETE CASCADE,
    post_id         INT REFERENCES detected_public_posts(id) ON DELETE SET NULL,
    platform        VARCHAR(40) NOT NULL,
    mention_type    VARCHAR(40) NOT NULL DEFAULT 'keyword', -- keyword, hashtag, direct
    matched_keyword VARCHAR(180),
    detected_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_leader_post_mentions_leader ON leader_post_mentions(leader_id, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_leader_post_mentions_post ON leader_post_mentions(post_id);
CREATE INDEX IF NOT EXISTS idx_leader_post_mentions_platform ON leader_post_mentions(platform, detected_at DESC);

-- 5. Leader Analytics Snapshots (historical performance data)
CREATE TABLE IF NOT EXISTS leader_analytics_snapshots (
    id                  SERIAL PRIMARY KEY,
    leader_id           INT NOT NULL REFERENCES tracked_leaders(id) ON DELETE CASCADE,
    snapshot_date       DATE NOT NULL,
    period_type         VARCHAR(20) NOT NULL, -- daily, weekly, monthly, quarterly, yearly
    detected_posts      INT NOT NULL DEFAULT 0,
    public_mentions     INT NOT NULL DEFAULT 0,
    total_engagement    BIGINT NOT NULL DEFAULT 0,
    likes               BIGINT NOT NULL DEFAULT 0,
    comments            BIGINT NOT NULL DEFAULT 0,
    shares              BIGINT NOT NULL DEFAULT 0,
    available_reach     BIGINT,
    impressions         BIGINT,
    positive_mentions   INT NOT NULL DEFAULT 0,
    neutral_mentions    INT NOT NULL DEFAULT 0,
    negative_mentions   INT NOT NULL DEFAULT 0,
    province_id         INT REFERENCES provinces(id) ON DELETE SET NULL,
    district_id         INT REFERENCES districts(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (leader_id, snapshot_date, period_type)
);
CREATE INDEX IF NOT EXISTS idx_leader_snapshots_leader ON leader_analytics_snapshots(leader_id, snapshot_date DESC);
CREATE INDEX IF NOT EXISTS idx_leader_snapshots_date ON leader_analytics_snapshots(snapshot_date DESC);
CREATE INDEX IF NOT EXISTS idx_leader_snapshots_province ON leader_analytics_snapshots(province_id, snapshot_date DESC);
CREATE INDEX IF NOT EXISTS idx_leader_snapshots_district ON leader_analytics_snapshots(district_id, snapshot_date DESC);

-- 6. Leader Platform Metrics (platform-specific performance)
CREATE TABLE IF NOT EXISTS leader_platform_metrics (
    id                  SERIAL PRIMARY KEY,
    leader_id           INT NOT NULL REFERENCES tracked_leaders(id) ON DELETE CASCADE,
    platform            VARCHAR(40) NOT NULL,
    metric_date         DATE NOT NULL,
    detected_posts      INT NOT NULL DEFAULT 0,
    public_mentions     INT NOT NULL DEFAULT 0,
    total_engagement    BIGINT NOT NULL DEFAULT 0,
    likes               BIGINT NOT NULL DEFAULT 0,
    comments            BIGINT NOT NULL DEFAULT 0,
    shares              BIGINT NOT NULL DEFAULT 0,
    reach               BIGINT,
    impressions         BIGINT,
    views               BIGINT,
    engagement_rate     NUMERIC(6,2),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (leader_id, platform, metric_date)
);
CREATE INDEX IF NOT EXISTS idx_leader_platform_leader ON leader_platform_metrics(leader_id, metric_date DESC);
CREATE INDEX IF NOT EXISTS idx_leader_platform_platform ON leader_platform_metrics(platform, metric_date DESC);

-- 7. Leader Sentiment Records (sentiment analysis with review workflow)
CREATE TABLE IF NOT EXISTS leader_sentiment_records (
    id                  SERIAL PRIMARY KEY,
    leader_id           INT NOT NULL REFERENCES tracked_leaders(id) ON DELETE CASCADE,
    post_id             INT REFERENCES detected_public_posts(id) ON DELETE SET NULL,
    platform            VARCHAR(40),
    sentiment           VARCHAR(20) NOT NULL, -- positive, neutral, negative, unclassified
    confidence_score    NUMERIC(5,2), -- 0.00 to 1.00
    reviewed_by         INT REFERENCES admins(id) ON DELETE SET NULL,
    reviewed_at         TIMESTAMPTZ,
    review_notes        TEXT,
    is_corrected        BOOLEAN NOT NULL DEFAULT FALSE,
    province_id         INT REFERENCES provinces(id) ON DELETE SET NULL,
    district_id         INT REFERENCES districts(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_leader_sentiment_leader ON leader_sentiment_records(leader_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leader_sentiment_post ON leader_sentiment_records(post_id);
CREATE INDEX IF NOT EXISTS idx_leader_sentiment_platform ON leader_sentiment_records(platform, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leader_sentiment_sentiment ON leader_sentiment_records(sentiment, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leader_sentiment_reviewed ON leader_sentiment_records(reviewed_by, reviewed_at DESC);

-- 8. Leader Performance Reports (report generation tracking)
CREATE TABLE IF NOT EXISTS leader_performance_reports (
    id                  SERIAL PRIMARY KEY,
    report_type         VARCHAR(60) NOT NULL, -- individual_leader, province, district, comparison, engagement, mention, sentiment, monthly, custom
    title               VARCHAR(255) NOT NULL,
    leader_id           INT REFERENCES tracked_leaders(id) ON DELETE SET NULL,
    province_id         INT REFERENCES provinces(id) ON DELETE SET NULL,
    district_id         INT REFERENCES districts(id) ON DELETE SET NULL,
    date_range_start    DATE NOT NULL,
    date_range_end      DATE NOT NULL,
    filters             JSONB,
    report_data         JSONB,
    file_path           TEXT,
    file_format         VARCHAR(20), -- pdf, excel, csv
    generated_by        INT REFERENCES admins(id) ON DELETE SET NULL,
    generated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_leader_reports_type ON leader_performance_reports(report_type, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_leader_reports_leader ON leader_performance_reports(leader_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_leader_reports_province ON leader_performance_reports(province_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_leader_reports_district ON leader_performance_reports(district_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_leader_reports_generated ON leader_performance_reports(generated_by, generated_at DESC);

-- 9. Leader Performance Audit Logs (audit trail for performance analytics)
CREATE TABLE IF NOT EXISTS leader_performance_audit_logs (
    id              SERIAL PRIMARY KEY,
    admin_id        INT REFERENCES admins(id) ON DELETE SET NULL,
    action          VARCHAR(100) NOT NULL,
    entity_type     VARCHAR(60), -- leader, province, district, report, sentiment
    entity_id       INT,
    description     TEXT,
    ip_address      VARCHAR(64),
    user_agent      VARCHAR(500),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_leader_audit_admin ON leader_performance_audit_logs(admin_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leader_audit_entity ON leader_performance_audit_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leader_audit_created ON leader_performance_audit_logs(created_at DESC);

-- 10. Add external_post_id to detected_public_posts if not exists (for linking to leader mentions)
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS external_post_id VARCHAR(190);

-- 11. Create view for leader performance summary (for quick queries)
CREATE OR REPLACE VIEW leader_performance_summary AS
SELECT
    tl.id AS leader_id,
    tl.name,
    tl.party,
    tl.position,
    tl.political_organization,
    tl.designation,
    p.name_en AS province_name,
    d.name_en AS district_name,
    COUNT(DISTINCT dpp.id) AS detected_posts_count,
    COUNT(DISTINCT lpm.id) AS mention_count,
    COALESCE(SUM(dpp.likes), 0) AS total_likes,
    COALESCE(SUM(dpp.comments), 0) AS total_comments,
    COALESCE(SUM(dpp.shares), 0) AS total_shares,
    COALESCE(SUM(dpp.likes + dpp.comments + dpp.shares), 0) AS total_engagement,
    COALESCE(SUM(dpp.impressions), 0) AS total_impressions,
    tl.monitoring_status,
    tl.is_active
FROM tracked_leaders tl
LEFT JOIN provinces p ON tl.province_id = p.id
LEFT JOIN districts d ON tl.district_id = d.id
LEFT JOIN detected_public_posts dpp ON dpp.leader_id = tl.id AND dpp.deleted_at IS NULL
LEFT JOIN leader_post_mentions lpm ON lpm.leader_id = tl.id
WHERE tl.deleted_at IS NULL
GROUP BY tl.id, tl.name, tl.party, tl.position, tl.political_organization, tl.designation,
         p.name_en, d.name_en, tl.monitoring_status, tl.is_active;

-- 12. Create view for province performance summary
CREATE OR REPLACE VIEW province_performance_summary AS
SELECT
    p.id AS province_id,
    p.slug AS province_slug,
    p.name_en AS province_name,
    COUNT(DISTINCT tl.id) AS tracked_leaders_count,
    COUNT(DISTINCT dpp.id) AS detected_posts_count,
    COUNT(DISTINCT lpm.id) AS mention_count,
    COALESCE(SUM(dpp.likes), 0) AS total_likes,
    COALESCE(SUM(dpp.comments), 0) AS total_comments,
    COALESCE(SUM(dpp.shares), 0) AS total_shares,
    COALESCE(SUM(dpp.likes + dpp.comments + dpp.shares), 0) AS total_engagement,
    COALESCE(SUM(dpp.impressions), 0) AS total_impressions,
    COALESCE(SUM(CASE WHEN dpp.sentiment = 'positive' THEN 1 ELSE 0 END), 0) AS positive_mentions,
    COALESCE(SUM(CASE WHEN dpp.sentiment = 'neutral' THEN 1 ELSE 0 END), 0) AS neutral_mentions,
    COALESCE(SUM(CASE WHEN dpp.sentiment = 'negative' THEN 1 ELSE 0 END), 0) AS negative_mentions
FROM provinces p
LEFT JOIN tracked_leaders tl ON tl.province_id = p.id AND tl.deleted_at IS NULL
LEFT JOIN detected_public_posts dpp ON dpp.leader_id = tl.id AND dpp.deleted_at IS NULL
LEFT JOIN leader_post_mentions lpm ON lpm.leader_id = tl.id
WHERE p.is_active = TRUE
GROUP BY p.id, p.slug, p.name_en;

-- 13. Create view for district performance summary
CREATE OR REPLACE VIEW district_performance_summary AS
SELECT
    d.id AS district_id,
    d.slug AS district_slug,
    d.name_en AS district_name,
    d.province_id,
    p.name_en AS province_name,
    COUNT(DISTINCT tl.id) AS tracked_leaders_count,
    COUNT(DISTINCT dpp.id) AS detected_posts_count,
    COUNT(DISTINCT lpm.id) AS mention_count,
    COALESCE(SUM(dpp.likes), 0) AS total_likes,
    COALESCE(SUM(dpp.comments), 0) AS total_comments,
    COALESCE(SUM(dpp.shares), 0) AS total_shares,
    COALESCE(SUM(dpp.likes + dpp.comments + dpp.shares), 0) AS total_engagement,
    COALESCE(SUM(dpp.impressions), 0) AS total_impressions,
    COALESCE(SUM(CASE WHEN dpp.sentiment = 'positive' THEN 1 ELSE 0 END), 0) AS positive_mentions,
    COALESCE(SUM(CASE WHEN dpp.sentiment = 'neutral' THEN 1 ELSE 0 END), 0) AS neutral_mentions,
    COALESCE(SUM(CASE WHEN dpp.sentiment = 'negative' THEN 1 ELSE 0 END), 0) AS negative_mentions
FROM districts d
LEFT JOIN provinces p ON d.province_id = p.id
LEFT JOIN tracked_leaders tl ON tl.district_id = d.id AND tl.deleted_at IS NULL
LEFT JOIN detected_public_posts dpp ON dpp.leader_id = tl.id AND dpp.deleted_at IS NULL
LEFT JOIN leader_post_mentions lpm ON lpm.leader_id = tl.id
GROUP BY d.id, d.slug, d.name_en, d.province_id, p.name_en;

COMMIT;
