BEGIN;

CREATE TABLE IF NOT EXISTS facebook_page_selections (
    admin_id INT PRIMARY KEY REFERENCES admins(id) ON DELETE CASCADE,
    selection_hash CHAR(64) NOT NULL,
    accounts_encrypted TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_facebook_page_selections_expiry ON facebook_page_selections (expires_at);

COMMIT;
