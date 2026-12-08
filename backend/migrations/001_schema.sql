-- 001_schema.sql — Political Social Media Management & Analytics PostgreSQL Schema
-- Requires PostgreSQL 14+

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. RBAC & Admin Users
CREATE TABLE IF NOT EXISTS roles (
    id          SERIAL PRIMARY KEY,
    slug        VARCHAR(60) UNIQUE NOT NULL,
    name        VARCHAR(120) NOT NULL,
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS permissions (
    id          SERIAL PRIMARY KEY,
    slug        VARCHAR(100) UNIQUE NOT NULL,
    name        VARCHAR(160) NOT NULL,
    module      VARCHAR(80) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id       INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id INT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS admins (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(160) NOT NULL,
    email         VARCHAR(190) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role          VARCHAR(60) NOT NULL DEFAULT 'admin',
    role_id       INT REFERENCES roles(id) ON DELETE SET NULL,
    avatar_url    TEXT,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id         SERIAL PRIMARY KEY,
    admin_id   INT REFERENCES admins(id) ON DELETE CASCADE,
    full_name  VARCHAR(160) NOT NULL,
    email      VARCHAR(190) UNIQUE NOT NULL,
    role_id    INT REFERENCES roles(id) ON DELETE SET NULL,
    status     VARCHAR(40) NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_resets (
    id         SERIAL PRIMARY KEY,
    admin_id   INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    token      VARCHAR(128) UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Social Platforms & Connected Accounts
CREATE TABLE IF NOT EXISTS social_platforms (
    id                    SERIAL PRIMARY KEY,
    slug                  VARCHAR(40) UNIQUE NOT NULL,
    name                  VARCHAR(80) NOT NULL,
    api_provider          VARCHAR(120) NOT NULL,
    supports_demographics BOOLEAN NOT NULL DEFAULT FALSE,
    supports_countries    BOOLEAN NOT NULL DEFAULT FALSE,
    supports_active_times BOOLEAN NOT NULL DEFAULT FALSE,
    notes                 TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS social_accounts (
    id                      SERIAL PRIMARY KEY,
    platform_id             INT REFERENCES social_platforms(id) ON DELETE SET NULL,
    platform                VARCHAR(40) NOT NULL,
    platform_account_id     VARCHAR(160),
    account_name            VARCHAR(255) NOT NULL,
    handle                  VARCHAR(255),
    status                  VARCHAR(40) NOT NULL DEFAULT 'pending',
    followers_count         BIGINT NOT NULL DEFAULT 0,
    following_count         BIGINT NOT NULL DEFAULT 0,
    posts_count             INT NOT NULL DEFAULT 0,
    access_token_encrypted  TEXT,
    refresh_token_encrypted TEXT,
    token_expires_at        TIMESTAMPTZ,
    scopes                  TEXT,
    is_demo                 BOOLEAN NOT NULL DEFAULT FALSE,
    last_synced_at          TIMESTAMPTZ,
    connected_at            TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_social_accounts_platform ON social_accounts(platform);
CREATE INDEX IF NOT EXISTS idx_social_accounts_status ON social_accounts(status);

CREATE TABLE IF NOT EXISTS oauth_tokens (
    id                      SERIAL PRIMARY KEY,
    account_id              INT NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
    access_token_encrypted  TEXT NOT NULL,
    refresh_token_encrypted TEXT,
    token_type              VARCHAR(40) DEFAULT 'Bearer',
    scopes                  TEXT,
    expires_at              TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_oauth_tokens_account ON oauth_tokens(account_id);

-- 3. Historical Snapshots & Analytics Tables
CREATE TABLE IF NOT EXISTS audience_snapshots (
    id                        SERIAL PRIMARY KEY,
    account_id                INT REFERENCES social_accounts(id) ON DELETE CASCADE,
    platform                  VARCHAR(40) NOT NULL,
    snapshot_date             DATE NOT NULL,
    followers                 BIGINT NOT NULL DEFAULT 0,
    likes                     BIGINT,
    page_likes                BIGINT,
    reactions                 BIGINT,
    comments                  BIGINT,
    shares                    BIGINT,
    saves                     BIGINT,
    reach                     BIGINT,
    impressions               BIGINT,
    video_views               BIGINT,
    reel_views                BIGINT,
    watch_time_minutes        BIGINT,
    avg_view_duration_seconds INT,
    page_views                BIGINT,
    profile_views             BIGINT,
    engagement_rate           NUMERIC(6,2),
    is_demo                   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (account_id, snapshot_date)
);
CREATE INDEX IF NOT EXISTS idx_audience_snapshots_date ON audience_snapshots(snapshot_date);
CREATE INDEX IF NOT EXISTS idx_audience_snapshots_platform ON audience_snapshots(platform, snapshot_date);

CREATE TABLE IF NOT EXISTS follower_growth (
    id              SERIAL PRIMARY KEY,
    account_id      INT REFERENCES social_accounts(id) ON DELETE CASCADE,
    platform        VARCHAR(40) NOT NULL,
    recorded_date   DATE NOT NULL,
    new_followers   INT NOT NULL DEFAULT 0,
    unfollows       INT NOT NULL DEFAULT 0,
    net_growth      INT NOT NULL DEFAULT 0,
    total_followers BIGINT NOT NULL DEFAULT 0,
    is_demo         BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (account_id, recorded_date)
);
CREATE INDEX IF NOT EXISTS idx_follower_growth_date ON follower_growth(recorded_date);
CREATE INDEX IF NOT EXISTS idx_follower_growth_platform ON follower_growth(platform, recorded_date);

CREATE TABLE IF NOT EXISTS engagement_analytics (
    id               SERIAL PRIMARY KEY,
    account_id       INT REFERENCES social_accounts(id) ON DELETE CASCADE,
    platform         VARCHAR(40) NOT NULL,
    recorded_date    DATE NOT NULL,
    likes            BIGINT NOT NULL DEFAULT 0,
    comments         BIGINT NOT NULL DEFAULT 0,
    shares           BIGINT NOT NULL DEFAULT 0,
    saves            BIGINT,
    reactions        BIGINT,
    reach            BIGINT,
    impressions      BIGINT,
    video_views      BIGINT,
    engagement_rate  NUMERIC(6,2),
    denominator_type VARCHAR(40) NOT NULL DEFAULT 'reach',
    is_demo          BOOLEAN NOT NULL DEFAULT FALSE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (account_id, recorded_date)
);
CREATE INDEX IF NOT EXISTS idx_engagement_analytics_date ON engagement_analytics(recorded_date);
CREATE INDEX IF NOT EXISTS idx_engagement_analytics_platform ON engagement_analytics(platform, recorded_date);

CREATE TABLE IF NOT EXISTS audience_demographics (
    id             SERIAL PRIMARY KEY,
    account_id     INT REFERENCES social_accounts(id) ON DELETE CASCADE,
    platform       VARCHAR(40) NOT NULL,
    snapshot_date  DATE NOT NULL,
    age_group      VARCHAR(20) NOT NULL,
    audience_count BIGINT NOT NULL DEFAULT 0,
    percentage     NUMERIC(5,2) NOT NULL DEFAULT 0,
    is_authorized  BOOLEAN NOT NULL DEFAULT TRUE,
    is_demo        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (account_id, snapshot_date, age_group)
);
CREATE INDEX IF NOT EXISTS idx_audience_demographics_platform ON audience_demographics(platform, snapshot_date);

CREATE TABLE IF NOT EXISTS audience_countries (
    id             SERIAL PRIMARY KEY,
    account_id     INT REFERENCES social_accounts(id) ON DELETE CASCADE,
    platform       VARCHAR(40) NOT NULL,
    snapshot_date  DATE NOT NULL,
    country_code   CHAR(2) NOT NULL,
    country_name   VARCHAR(100) NOT NULL,
    audience_count BIGINT NOT NULL DEFAULT 0,
    percentage     NUMERIC(5,2) NOT NULL DEFAULT 0,
    growth_pct     NUMERIC(6,2) NOT NULL DEFAULT 0,
    is_demo        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (account_id, snapshot_date, country_code)
);
CREATE INDEX IF NOT EXISTS idx_audience_countries_platform ON audience_countries(platform, snapshot_date);

CREATE TABLE IF NOT EXISTS audience_activity (
    id               SERIAL PRIMARY KEY,
    account_id       INT REFERENCES social_accounts(id) ON DELETE CASCADE,
    platform         VARCHAR(40) NOT NULL,
    day_of_week      SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7), -- 1=Mon..7=Sun
    hour_slot        SMALLINT NOT NULL CHECK (hour_slot BETWEEN 0 AND 23),
    active_score     INT NOT NULL DEFAULT 0,
    engagement_count INT NOT NULL DEFAULT 0,
    is_demo          BOOLEAN NOT NULL DEFAULT FALSE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (account_id, day_of_week, hour_slot)
);
CREATE INDEX IF NOT EXISTS idx_audience_activity_platform ON audience_activity(platform);

CREATE TABLE IF NOT EXISTS analytics_snapshots (
    id            SERIAL PRIMARY KEY,
    snapshot_date DATE NOT NULL,
    platform      VARCHAR(40) NOT NULL,
    metric_key    VARCHAR(80) NOT NULL,
    metric_value  NUMERIC(14,2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_analytics_snapshots_date ON analytics_snapshots(snapshot_date);

-- 4. Campaigns & Content Publishing Pipeline
CREATE TABLE IF NOT EXISTS campaigns (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(200) NOT NULL,
    description TEXT,
    start_date  DATE,
    end_date    DATE,
    status      VARCHAR(40) NOT NULL DEFAULT 'draft',
    platforms   JSONB NOT NULL DEFAULT '[]'::jsonb,
    budget      NUMERIC(12,2),
    created_by  INT REFERENCES admins(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS social_posts (
    id          SERIAL PRIMARY KEY,
    account_id  INT REFERENCES social_accounts(id) ON DELETE SET NULL,
    campaign_id INT REFERENCES campaigns(id) ON DELETE SET NULL,
    author_id   INT REFERENCES admins(id) ON DELETE SET NULL,
    title       VARCHAR(255) NOT NULL,
    content     TEXT NOT NULL,
    media_url   TEXT,
    status      VARCHAR(40) NOT NULL DEFAULT 'draft',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_social_posts_status ON social_posts(status);

CREATE TABLE IF NOT EXISTS post_approvals (
    id          SERIAL PRIMARY KEY,
    post_id     INT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
    reviewer_id INT REFERENCES admins(id) ON DELETE SET NULL,
    action      VARCHAR(40) NOT NULL,
    comment     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS scheduled_posts (
    id            SERIAL PRIMARY KEY,
    post_id       INT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
    scheduled_for TIMESTAMPTZ NOT NULL,
    status        VARCHAR(40) NOT NULL DEFAULT 'scheduled',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_time ON scheduled_posts(scheduled_for);

CREATE TABLE IF NOT EXISTS published_posts (
    id                 SERIAL PRIMARY KEY,
    post_id            INT REFERENCES social_posts(id) ON DELETE SET NULL,
    account_id         INT REFERENCES social_accounts(id) ON DELETE SET NULL,
    platform           VARCHAR(40) NOT NULL,
    external_post_id   VARCHAR(180),
    post_url           TEXT,
    thumbnail_url      TEXT,
    description        TEXT NOT NULL,
    likes              BIGINT NOT NULL DEFAULT 0,
    comments           BIGINT NOT NULL DEFAULT 0,
    shares             BIGINT NOT NULL DEFAULT 0,
    saves              BIGINT,
    reactions          BIGINT,
    reach              BIGINT,
    impressions        BIGINT,
    video_views        BIGINT,
    engagement_rate    NUMERIC(6,2),
    is_demo            BOOLEAN NOT NULL DEFAULT FALSE,
    published_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_published_posts_platform ON published_posts(platform, published_at DESC);

CREATE TABLE IF NOT EXISTS post_analytics (
    id                SERIAL PRIMARY KEY,
    published_post_id INT NOT NULL REFERENCES published_posts(id) ON DELETE CASCADE,
    platform          VARCHAR(40) NOT NULL,
    interval_label    VARCHAR(20),
    snapshot_date     DATE NOT NULL,
    likes             BIGINT NOT NULL DEFAULT 0,
    comments          BIGINT NOT NULL DEFAULT 0,
    shares            BIGINT NOT NULL DEFAULT 0,
    saves             BIGINT,
    reactions         BIGINT,
    reach             BIGINT,
    impressions       BIGINT,
    video_views       BIGINT,
    engagement_rate   NUMERIC(6,2),
    is_demo           BOOLEAN NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Political Monitoring
CREATE TABLE IF NOT EXISTS tracked_leaders (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(255) NOT NULL,
    party       VARCHAR(120),
    position    VARCHAR(160),
    country     VARCHAR(120) NOT NULL DEFAULT 'India',
    avatar_url  TEXT,
    profile_url TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tracked_keywords (
    id         SERIAL PRIMARY KEY,
    leader_id  INT REFERENCES tracked_leaders(id) ON DELETE SET NULL,
    keyword    VARCHAR(180) NOT NULL,
    platform   VARCHAR(40),
    is_active  BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS monitoring_keywords (
    id         SERIAL PRIMARY KEY,
    leader_id  INT REFERENCES tracked_leaders(id) ON DELETE SET NULL,
    keyword    VARCHAR(180) NOT NULL,
    platform   VARCHAR(40),
    is_active  BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS detected_public_posts (
    id            SERIAL PRIMARY KEY,
    leader_id     INT REFERENCES tracked_leaders(id) ON DELETE SET NULL,
    keyword_id    INT REFERENCES tracked_keywords(id) ON DELETE SET NULL,
    platform      VARCHAR(40) NOT NULL,
    author_name   VARCHAR(255),
    author_handle VARCHAR(255),
    content       TEXT NOT NULL,
    post_url      TEXT,
    sentiment     VARCHAR(20) NOT NULL DEFAULT 'neutral',
    status        VARCHAR(30) NOT NULL DEFAULT 'new',
    likes         INT NOT NULL DEFAULT 0,
    comments      INT NOT NULL DEFAULT 0,
    shares        INT NOT NULL DEFAULT 0,
    impressions   INT NOT NULL DEFAULT 0,
    published_at  TIMESTAMPTZ,
    detected_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_detected_posts_platform ON detected_public_posts(platform, detected_at DESC);

-- 6. Notifications, Sync Logs, Audit Logs & Settings
CREATE TABLE IF NOT EXISTS notifications (
    id         SERIAL PRIMARY KEY,
    admin_id   INT REFERENCES admins(id) ON DELETE CASCADE,
    type       VARCHAR(40) NOT NULL DEFAULT 'system',
    title      VARCHAR(255) NOT NULL,
    message    TEXT NOT NULL,
    link       VARCHAR(255),
    is_read    BOOLEAN NOT NULL DEFAULT FALSE,
    read_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS sync_logs (
    id                   SERIAL PRIMARY KEY,
    account_id           INT REFERENCES social_accounts(id) ON DELETE CASCADE,
    platform             VARCHAR(40) NOT NULL,
    status               VARCHAR(40) NOT NULL,
    records_synced       INT NOT NULL DEFAULT 0,
    rate_limit_remaining INT,
    error_message        TEXT,
    started_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at          TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_sync_logs_account ON sync_logs(account_id, started_at DESC);

CREATE TABLE IF NOT EXISTS admin_activity_logs (
    id          SERIAL PRIMARY KEY,
    admin_id    INT REFERENCES admins(id) ON DELETE SET NULL,
    action      VARCHAR(100) NOT NULL,
    entity_type VARCHAR(60),
    entity_id   INT,
    description TEXT,
    ip_address  VARCHAR(64),
    user_agent  VARCHAR(500),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_activity_created ON admin_activity_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
    id          SERIAL PRIMARY KEY,
    admin_id    INT REFERENCES admins(id) ON DELETE SET NULL,
    action      VARCHAR(100) NOT NULL,
    entity_type VARCHAR(60),
    entity_id   INT,
    description TEXT,
    ip_address  VARCHAR(64),
    user_agent  VARCHAR(500),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
    key        VARCHAR(120) PRIMARY KEY,
    value      TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
