ALTER TABLE social_accounts ADD COLUMN IF NOT EXISTS video_views_count BIGINT;

CREATE TABLE IF NOT EXISTS social_account_snapshots (
    account_id INT NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
    synced_at TIMESTAMPTZ NOT NULL,
    followers_count BIGINT CHECK (followers_count >= 0),
    following_count BIGINT CHECK (following_count >= 0),
    posts_count INT CHECK (posts_count >= 0),
    video_views_count BIGINT CHECK (video_views_count >= 0),
    PRIMARY KEY (account_id, synced_at)
);

CREATE INDEX IF NOT EXISTS idx_published_posts_account_time
ON published_posts(account_id, published_at DESC, id DESC) WHERE account_id IS NOT NULL;
