-- =====================================================================
-- Political Leader Social Media Monitoring & Management — PostgreSQL
-- Run with: psql -U postgres -d political_monitor -f database.sql
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------
-- 1. admins
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admins (
    id            BIGSERIAL PRIMARY KEY,
    name          VARCHAR(255) NOT NULL,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role          VARCHAR(50)  NOT NULL DEFAULT 'admin'
                  CHECK (role IN ('super_admin', 'admin', 'editor', 'viewer')),
    avatar_url    TEXT,
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 2. social_accounts — connected platform accounts (tokens server-side)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS social_accounts (
    id                      BIGSERIAL PRIMARY KEY,
    platform                VARCHAR(50) NOT NULL
                            CHECK (platform IN ('facebook', 'instagram', 'youtube', 'tiktok', 'linkedin', 'x')),
    account_name            VARCHAR(255) NOT NULL,
    handle                  VARCHAR(255),
    status                  VARCHAR(30) NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('connected', 'disconnected', 'pending', 'error')),
    followers_count         BIGINT       NOT NULL DEFAULT 0,
    following_count         BIGINT       NOT NULL DEFAULT 0,
    posts_count             BIGINT       NOT NULL DEFAULT 0,
    access_token_encrypted  TEXT,          -- AES-256-GCM blob, never sent to client
    token_expires_at        TIMESTAMPTZ,
    last_synced_at          TIMESTAMPTZ,
    connected_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_social_accounts_platform ON social_accounts(platform);
CREATE INDEX IF NOT EXISTS idx_social_accounts_status   ON social_accounts(status);

-- ---------------------------------------------------------------------
-- 3. tracked_leaders
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tracked_leaders (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(255) NOT NULL,
    party       VARCHAR(120),
    position    VARCHAR(160),
    country     VARCHAR(120) DEFAULT 'India',
    avatar_url  TEXT,
    profile_url TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tracked_leaders_active ON tracked_leaders(is_active);

-- ---------------------------------------------------------------------
-- 4. tracked_keywords
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tracked_keywords (
    id         BIGSERIAL PRIMARY KEY,
    keyword    VARCHAR(255) NOT NULL,
    leader_id  BIGINT REFERENCES tracked_leaders(id) ON DELETE SET NULL,
    is_active  BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (keyword, leader_id)
);
CREATE INDEX IF NOT EXISTS idx_tracked_keywords_active ON tracked_keywords(is_active);

-- ---------------------------------------------------------------------
-- 5. detected_public_posts — public monitoring feed
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS detected_public_posts (
    id               BIGSERIAL PRIMARY KEY,
    external_post_id VARCHAR(255),
    platform         VARCHAR(50) NOT NULL
                     CHECK (platform IN ('facebook', 'instagram', 'youtube', 'tiktok', 'linkedin', 'x')),
    post_url         TEXT,
    author_handle    VARCHAR(255),
    author_name      VARCHAR(255),
    content          TEXT NOT NULL,
    published_at     TIMESTAMPTZ,
    detected_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    likes            INTEGER NOT NULL DEFAULT 0,
    comments         INTEGER NOT NULL DEFAULT 0,
    shares           INTEGER NOT NULL DEFAULT 0,
    impressions      BIGINT   NOT NULL DEFAULT 0,
    sentiment        VARCHAR(20) NOT NULL DEFAULT 'neutral'
                     CHECK (sentiment IN ('positive', 'negative', 'neutral')),
    status           VARCHAR(30) NOT NULL DEFAULT 'new'
                     CHECK (status IN ('new', 'verified', 'flagged', 'dismissed')),
    relevance_score  NUMERIC(4,2) NOT NULL DEFAULT 0,
    leader_id        BIGINT REFERENCES tracked_leaders(id) ON DELETE SET NULL,
    keyword_id       BIGINT REFERENCES tracked_keywords(id) ON DELETE SET NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_detected_platform_post
    ON detected_public_posts(platform, external_post_id)
    WHERE external_post_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_detected_detected_at ON detected_public_posts(detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_detected_platform    ON detected_public_posts(platform);
CREATE INDEX IF NOT EXISTS idx_detected_sentiment   ON detected_public_posts(sentiment);
CREATE INDEX IF NOT EXISTS idx_detected_leader      ON detected_public_posts(leader_id);
CREATE INDEX IF NOT EXISTS idx_detected_content     ON detected_public_posts USING gin (to_tsvector('english', content));

-- ---------------------------------------------------------------------
-- 6. social_posts — owned content drafts
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS social_posts (
    id         BIGSERIAL PRIMARY KEY,
    account_id BIGINT REFERENCES social_accounts(id) ON DELETE SET NULL,
    author_id  BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    campaign_id BIGINT,  -- FK added after campaigns table is created
    title      VARCHAR(255),
    content    TEXT NOT NULL,
    media_url  TEXT,
    status     VARCHAR(30) NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'published')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_social_posts_status   ON social_posts(status);
CREATE INDEX IF NOT EXISTS idx_social_posts_account  ON social_posts(account_id);

-- ---------------------------------------------------------------------
-- 7. post_approvals — review workflow
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS post_approvals (
    id         BIGSERIAL PRIMARY KEY,
    post_id    BIGINT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
    admin_id   BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    action     VARCHAR(20) NOT NULL CHECK (action IN ('approved', 'rejected')),
    comment    TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_post_approvals_post ON post_approvals(post_id);

-- ---------------------------------------------------------------------
-- 8. scheduled_posts
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS scheduled_posts (
    id            BIGSERIAL PRIMARY KEY,
    post_id       BIGINT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
    scheduled_for TIMESTAMPTZ NOT NULL,
    status        VARCHAR(30) NOT NULL DEFAULT 'scheduled'
                  CHECK (status IN ('scheduled', 'published', 'cancelled', 'failed')),
    published_at  TIMESTAMPTZ,
    error_message TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_scheduled_for_status ON scheduled_posts(status, scheduled_for);

-- ---------------------------------------------------------------------
-- 9. published_posts — actually published content + metrics
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS published_posts (
    id               BIGSERIAL PRIMARY KEY,
    post_id          BIGINT REFERENCES social_posts(id) ON DELETE SET NULL,
    scheduled_post_id BIGINT REFERENCES scheduled_posts(id) ON DELETE SET NULL,
    platform         VARCHAR(50) NOT NULL
                     CHECK (platform IN ('facebook', 'instagram', 'youtube', 'tiktok', 'linkedin', 'x')),
    external_post_id VARCHAR(255),
    post_url         TEXT,
    likes            INTEGER NOT NULL DEFAULT 0,
    comments         INTEGER NOT NULL DEFAULT 0,
    shares           INTEGER NOT NULL DEFAULT 0,
    impressions      BIGINT   NOT NULL DEFAULT 0,
    published_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_published_platform_post
    ON published_posts(platform, external_post_id)
    WHERE external_post_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_published_published_at ON published_posts(published_at DESC);

-- ---------------------------------------------------------------------
-- 10. notifications
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id         BIGSERIAL PRIMARY KEY,
    admin_id   BIGINT REFERENCES admins(id) ON DELETE CASCADE, -- NULL = broadcast
    type       VARCHAR(60) NOT NULL DEFAULT 'info',
    title      VARCHAR(255) NOT NULL,
    message    TEXT,
    link       VARCHAR(500),
    is_read    BOOLEAN NOT NULL DEFAULT FALSE,
    read_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_admin_read ON notifications(admin_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_created    ON notifications(created_at DESC);

-- ---------------------------------------------------------------------
-- 11. admin_activity_logs — audit trail
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admin_activity_logs (
    id          BIGSERIAL PRIMARY KEY,
    admin_id    BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    action      VARCHAR(120) NOT NULL,
    entity_type VARCHAR(60),
    entity_id   BIGINT,
    description TEXT,
    ip_address  VARCHAR(45),
    user_agent  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_activity_created ON admin_activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_admin   ON admin_activity_logs(admin_id);

-- ---------------------------------------------------------------------
-- 12. analytics_snapshots — periodic metric rollups
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS analytics_snapshots (
    id            BIGSERIAL PRIMARY KEY,
    snapshot_date DATE NOT NULL,
    platform      VARCHAR(50) NOT NULL,
    metric_key    VARCHAR(80) NOT NULL,
    metric_value  NUMERIC(18,2) NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (snapshot_date, platform, metric_key)
);
CREATE INDEX IF NOT EXISTS idx_snapshots_date ON analytics_snapshots(snapshot_date DESC);

-- ---------------------------------------------------------------------
-- 13. password_resets — secure password reset tokens (hashed at rest)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS password_resets (
    id         BIGSERIAL PRIMARY KEY,
    email      VARCHAR(255) NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_resets_email ON password_resets(email);

-- ---------------------------------------------------------------------
-- 14. app_settings — general application configuration (key/value)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_settings (
    key         VARCHAR(120) PRIMARY KEY,
    value       TEXT,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- 15. campaigns
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS campaigns (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(255) NOT NULL,
    description TEXT,
    start_date  DATE,
    end_date    DATE,
    status      VARCHAR(30) NOT NULL DEFAULT 'draft'
                CHECK (status IN ('draft', 'active', 'paused', 'completed', 'archived')),
    platforms   TEXT[] NOT NULL DEFAULT '{}',
    budget      NUMERIC(14,2),
    created_by  BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);

ALTER TABLE social_posts
    ADD CONSTRAINT fk_social_posts_campaign
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['admins','social_accounts','tracked_leaders','detected_public_posts','social_posts','scheduled_posts','campaigns']
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_touch_%I ON %I', t, t);
        EXECUTE format('CREATE TRIGGER trg_touch_%I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_updated_at()', t, t);
    END LOOP;
END $$;

-- =====================================================================
-- SEED DATA (demo)
-- =====================================================================
-- Default admin: admin@demo.com / admin123  (bcrypt via pgcrypto)
INSERT INTO admins (name, email, password_hash, role)
SELECT 'Aarav Sharma', 'admin@demo.com',
       crypt('admin123', gen_salt('bf')), 'super_admin'
WHERE NOT EXISTS (SELECT 1 FROM admins WHERE email = 'admin@demo.com');

INSERT INTO tracked_leaders (name, party, position) VALUES
    ('Aarav Sharma',   'National Unity Party',  'Prime Minister'),
    ('Meera Iyer',     'Progressive Alliance',  'Leader of Opposition'),
    ('Rohan Verma',    'Regional Front',        'Chief Minister'),
    ('Priya Nair',     'Green Coalition',       'Cabinet Minister'),
    ('Karan Malhotra','National Unity Party',  'Finance Minister')
ON CONFLICT DO NOTHING;

INSERT INTO tracked_keywords (keyword, leader_id)
SELECT k.keyword, l.id
FROM (VALUES
    ('infrastructure', 'Aarav Sharma'),
    ('education',      'Meera Iyer'),
    ('healthcare',     'Rohan Verma'),
    ('climate',        'Priya Nair'),
    ('economy',        'Karan Malhotra')
) AS k(keyword, leader)
JOIN tracked_leaders l ON l.name = k.leader
WHERE NOT EXISTS (SELECT 1 FROM tracked_keywords tk WHERE tk.keyword = k.keyword AND tk.leader_id = l.id);

INSERT INTO social_accounts (platform, account_name, handle, status, followers_count, posts_count, connected_at)
SELECT * FROM (VALUES
    ('facebook',  'NUP Official',        '@nup.official',   'connected',  48200, 312, NOW() - INTERVAL '90 days'),
    ('instagram', 'NUP Official',        '@nup.official',   'connected',  96400, 540, NOW() - INTERVAL '80 days'),
    ('youtube',   'NUP Channel',         '@nupchannel',     'connected',  128000, 88, NOW() - INTERVAL '120 days'),
    ('x',         'NUP Spokesperson',    '@nup_press',      'connected',  31400, 1290, NOW() - INTERVAL '60 days'),
    ('linkedin',  'NUP Leadership',      'nup-leadership',  'connected',  18900, 76,  NOW() - INTERVAL '45 days'),
    ('tiktok',    'NUP Youth Wing',      '@nup.youth',      'error',      22100, 140, NOW() - INTERVAL '30 days')
) AS v(platform, account_name, handle, status, followers_count, posts_count, connected_at)
WHERE NOT EXISTS (SELECT 1 FROM social_accounts WHERE handle = v.handle);

-- Sample detected public posts spread over the last 14 days
INSERT INTO detected_public_posts
    (external_post_id, platform, post_url, author_handle, author_name, content,
     published_at, likes, comments, shares, impressions, sentiment, status,
     relevance_score, leader_id, keyword_id)
SELECT
    'seed-' || g || '-' || p.platform,
    p.platform,
    'https://example.com/' || p.platform || '/post/' || g,
    'citizen_' || g,
    'Citizen ' || g,
    CASE p.platform WHEN 'youtube' THEN
        'PM Sharma announces new ' || kw.keyword || ' initiative — great progress for the nation.'
    ELSE
        'Discussion about ' || kw.keyword || ' reform continues to gain support. ' ||
        CASE WHEN g % 4 = 0 THEN 'Corruption allegations worry voters.'
             WHEN g % 4 = 1 THEN 'Strong leadership praised by citizens.'
             WHEN g % 4 = 2 THEN 'Policy details remain unclear.'
             ELSE 'Mixed reactions from the public.' END
    END,
    NOW() - (g || ' days')::interval - (g % 12 || ' hours')::interval,
    120 + (g * 37) % 4200,
    8 + (g * 11) % 320,
    4 + (g * 5) % 210,
    3000 + (g * 911) % 88000,
    CASE WHEN g % 4 = 0 THEN 'negative' WHEN g % 4 = 3 THEN 'neutral' ELSE 'positive' END,
    CASE WHEN g % 5 = 0 THEN 'verified' WHEN g % 7 = 0 THEN 'flagged' ELSE 'new' END,
    0.2 + (g % 8) * 0.1,
    l.id,
    kw.id
FROM generate_series(1, 60) AS g
CROSS JOIN (VALUES ('facebook'),('instagram'),('youtube'),('x'),('linkedin'),('tiktok')) AS p(platform)
JOIN tracked_leaders l ON l.id = 1 + (g % 5)
JOIN tracked_keywords kw ON kw.id = 1 + ((g + CASE p.platform
    WHEN 'facebook' THEN 0 WHEN 'instagram' THEN 1 WHEN 'youtube' THEN 2
    WHEN 'x' THEN 3 WHEN 'linkedin' THEN 4 WHEN 'tiktok' THEN 5 END) % 5)
WHERE NOT EXISTS (
    SELECT 1 FROM detected_public_posts d
    WHERE d.external_post_id = 'seed-' || g || '-' || p.platform
);

-- Sample owned content + schedule + published metrics
INSERT INTO social_posts (account_id, author_id, title, content, status)
SELECT a.id, ad.id, v.title, v.content, v.status::varchar
FROM (VALUES
    (1, 'Infrastructure push — week 1 recap', 'Our infrastructure mission is delivering results. New highways, upgraded rail links and 24/7 power corridors are transforming connectivity.', 'approved'),
    (2, 'Education for every child', 'Every child deserves a classroom, a teacher and a future. Here is what the new education package means for your district.', 'pending'),
    (3, 'Healthcare camps in rural districts', 'Free healthcare camps are reaching 40 districts this month. Book a slot and prioritize your family''s wellbeing.', 'draft'),
    (4, 'Economic outlook Q3', 'Inflation eases to a 6-quarter low while manufacturing output rises. The recovery is broad-based and real.', 'approved')
) AS v(account_id, title, content, status)
JOIN social_accounts a ON a.id = v.account_id
JOIN admins ad ON ad.email = 'admin@demo.com'
WHERE NOT EXISTS (SELECT 1 FROM social_posts WHERE title = v.title);

INSERT INTO scheduled_posts (post_id, scheduled_for, status)
SELECT p.id, NOW() + (v.hrs || ' hours')::interval, 'scheduled'
FROM (VALUES (1, 6), (2, 26), (3, 50), (4, 74)) AS v(post_id, hrs)
JOIN social_posts p ON p.id = v.post_id
WHERE NOT EXISTS (SELECT 1 FROM scheduled_posts s WHERE s.post_id = p.id AND s.status = 'scheduled');

INSERT INTO published_posts (post_id, platform, external_post_id, post_url, likes, comments, shares, impressions, published_at)
SELECT p.id, a.platform, 'pub-' || p.id || '-' || a.platform, 'https://example.com/' || a.platform || '/p/' || p.id,
       800 + (p.id * 137) % 9000, 40 + (p.id * 23) % 700, 20 + (p.id * 11) % 400,
       25000 + (p.id * 7311) % 420000,
       NOW() - (p.id || ' days')::interval
FROM social_posts p
JOIN social_accounts a ON a.id = p.account_id
WHERE p.status = 'published' OR p.id <= 2
ON CONFLICT DO NOTHING;

INSERT INTO notifications (admin_id, type, title, message, link)
SELECT NULL, v.type, v.title, v.message, v.link
FROM (VALUES
    ('monitoring', 'Negative sentiment spike', 'Mentions of "economy" turned negative in the last 24h. 14 posts flagged for review.', '/posts'),
    ('schedule',   'Post scheduled',          '"Infrastructure push — week 1 recap" is scheduled to publish in 6 hours.', '/schedule'),
    ('system',     'Sync completed',          'YouTube channel sync finished: 12 new videos indexed, 3 posts matched keywords.', '/platforms'),
    ('approval',   'Content awaiting review',  '"Education for every child" has been pending approval for over 24 hours.', '/content')
) AS v(type, title, message, link)
WHERE NOT EXISTS (SELECT 1 FROM notifications n WHERE n.title = v.title);

INSERT INTO admin_activity_logs (admin_id, action, entity_type, entity_id, description)
SELECT ad.id, v.action, v.entity_type, v.entity_id, v.description
FROM (VALUES
    ('auth.login',          'admin',    1, 'Admin logged in'),
    ('post.approve',        'post',     1, 'Approved post "Infrastructure push — week 1 recap"'),
    ('post.schedule',       'post',     2, 'Scheduled post for publication'),
    ('monitoring.sync',     'sync',     NULL, 'Manual monitoring sync triggered'),
    ('leader.add',          'leader',   5, 'Started tracking Karan Malhotra')
) AS v(action, entity_type, entity_id, description)
JOIN admins ad ON ad.email = 'admin@demo.com'
WHERE NOT EXISTS (SELECT 1 FROM admin_activity_logs a WHERE a.description = v.description);
