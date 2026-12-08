BEGIN;

ALTER TABLE scheduled_posts
    ADD COLUMN IF NOT EXISTS auto_publish BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS auto_publish_enabled_by BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS finished_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS error_message TEXT;

ALTER TABLE scheduled_posts DROP CONSTRAINT IF EXISTS scheduled_posts_status_check;
ALTER TABLE scheduled_posts ADD CONSTRAINT scheduled_posts_status_check
    CHECK (status IN ('scheduled', 'running', 'published', 'cancelled', 'failed', 'partial', 'submitted', 'unknown'));

-- Existing calendar entries are deliberately left plan-only, including historical duplicates.
CREATE UNIQUE INDEX IF NOT EXISTS idx_scheduled_posts_active_auto
    ON scheduled_posts (post_id) WHERE auto_publish AND status IN ('scheduled', 'running');
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_auto_queue
    ON scheduled_posts (scheduled_for, id) WHERE auto_publish AND status IN ('scheduled', 'running');

COMMIT;
