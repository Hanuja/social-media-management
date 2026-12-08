-- Broadcast read receipts. Apply after the base schema, before deploying the API changes.
BEGIN;

CREATE TABLE IF NOT EXISTS admin_notification_reads (
    admin_id        BIGINT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    notification_id BIGINT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
    read_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (admin_id, notification_id)
);

CREATE INDEX IF NOT EXISTS idx_admin_notification_reads_notification
    ON admin_notification_reads (notification_id);
CREATE INDEX IF NOT EXISTS idx_notifications_admin_created_id
    ON notifications (admin_id, created_at DESC, id DESC);

-- Legacy broadcast flags never identified the reader, so do not backfill them.
-- Personal notifications continue using their existing is_read and read_at values.
COMMIT;
