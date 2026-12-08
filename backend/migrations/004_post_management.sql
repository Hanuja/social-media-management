BEGIN;

ALTER TABLE social_posts
    ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS hashtags JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(hashtags) = 'array'),
    ADD COLUMN IF NOT EXISTS mentions JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(mentions) = 'array'),
    ADD COLUMN IF NOT EXISTS location TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS media JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(media) = 'array');

-- Older installations from database.sql used admin_id and a closed set of post states.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'post_approvals'::regclass
               AND attname = 'admin_id' AND NOT attisdropped)
       AND NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'post_approvals'::regclass
                       AND attname = 'reviewer_id' AND NOT attisdropped) THEN
        ALTER TABLE post_approvals RENAME COLUMN admin_id TO reviewer_id;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'social_posts'::regclass
               AND conname = 'social_posts_status_check'
               AND pg_get_constraintdef(oid) NOT LIKE '%''partial''%') THEN
        ALTER TABLE social_posts DROP CONSTRAINT social_posts_status_check;
        ALTER TABLE social_posts ADD CONSTRAINT social_posts_status_check
            CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'published', 'partial'));
    END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS post_targets (
    post_id       BIGINT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
    account_id    BIGINT NOT NULL REFERENCES social_accounts(id) ON DELETE RESTRICT,
    caption       TEXT,
    description   TEXT,
    hashtags      JSONB CHECK (jsonb_typeof(hashtags) = 'array'),
    mentions      JSONB CHECK (jsonb_typeof(mentions) = 'array'),
    location      TEXT,
    status        VARCHAR(40) NOT NULL DEFAULT 'ready'
                  CHECK (status IN ('ready', 'publishing', 'submitted', 'published', 'failed', 'unknown')),
    external_id   TEXT,
    external_url  TEXT,
    error_message TEXT,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (post_id, account_id)
);

CREATE INDEX IF NOT EXISTS idx_post_targets_account ON post_targets (account_id);
CREATE INDEX IF NOT EXISTS idx_post_approvals_post ON post_approvals (post_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_post ON scheduled_posts (post_id);
CREATE INDEX IF NOT EXISTS idx_published_posts_post ON published_posts (post_id) WHERE post_id IS NOT NULL;

-- Backfill legacy single-account posts without resetting existing delivery state.
-- Unattributed partial deliveries are unknown; linked legacy publications are never made ready again.
INSERT INTO post_targets (post_id, account_id, status, external_id, external_url)
SELECT p.id, p.account_id,
       CASE WHEN pub.id IS NOT NULL OR p.status = 'published' THEN 'published'
            WHEN p.status = 'partial' THEN 'unknown'
            ELSE 'ready' END,
       pub.external_post_id, pub.post_url
FROM social_posts p
JOIN social_accounts a ON a.id = p.account_id
LEFT JOIN LATERAL (
    SELECT pp.id, pp.external_post_id, pp.post_url
    FROM published_posts pp
    WHERE pp.post_id = p.id
      AND (to_jsonb(pp)->>'account_id' = p.account_id::text
           OR (to_jsonb(pp)->>'account_id' IS NULL AND pp.platform = a.platform))
    ORDER BY pp.published_at DESC, pp.id DESC
    LIMIT 1
) pub ON TRUE
WHERE NOT EXISTS (SELECT 1 FROM post_targets t WHERE t.post_id = p.id AND t.account_id = p.account_id)
ON CONFLICT (post_id, account_id) DO NOTHING;

COMMIT;
