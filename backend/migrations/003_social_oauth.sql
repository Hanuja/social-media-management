BEGIN;

ALTER TABLE social_accounts
    ADD COLUMN IF NOT EXISTS profile_image_url TEXT,
    ALTER COLUMN followers_count DROP NOT NULL,
    ALTER COLUMN following_count DROP NOT NULL,
    ALTER COLUMN posts_count DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_social_accounts_live_identity
    ON social_accounts (platform, platform_account_id)
    WHERE NOT is_demo AND platform_account_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS social_oauth_attempts (
    state_hash CHAR(64) PRIMARY KEY,
    admin_id INT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    account_id INT REFERENCES social_accounts(id) ON DELETE CASCADE,
    platform VARCHAR(40) NOT NULL,
    pkce_verifier VARCHAR(128),
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_social_oauth_attempts_expiry ON social_oauth_attempts (expires_at);

COMMIT;
