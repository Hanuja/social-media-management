BEGIN;

CREATE TABLE IF NOT EXISTS engagement_inbox (
    id           BIGSERIAL PRIMARY KEY,
    kind         VARCHAR(12) NOT NULL,
    account_id   BIGINT NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
    source       VARCHAR(32) NOT NULL CHECK (source = 'admin_csv'),
    external_id  VARCHAR(200) NOT NULL,
    author_name  VARCHAR(160) NOT NULL,
    content      TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 8000),
    status       VARCHAR(16) NOT NULL,
    occurred_at  TIMESTAMPTZ NOT NULL,
    imported_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    imported_by  BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    triaged_at   TIMESTAMPTZ,
    triaged_by   BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    UNIQUE (kind, account_id, source, external_id),
    CHECK ((kind = 'comments' AND status IN ('pending', 'reviewed', 'resolved'))
        OR (kind = 'messages' AND status IN ('unread', 'read', 'resolved')))
);

CREATE INDEX IF NOT EXISTS idx_engagement_inbox_queue
    ON engagement_inbox (kind, occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_engagement_inbox_status
    ON engagement_inbox (kind, status, occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_engagement_inbox_account
    ON engagement_inbox (account_id, kind, occurred_at DESC, id DESC);

COMMIT;
