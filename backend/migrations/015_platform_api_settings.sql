BEGIN;

-- =====================================================
-- PLATFORM API SETTINGS MODULE
-- =====================================================

-- 1. API App Configurations (Store platform app credentials)
CREATE TABLE IF NOT EXISTS api_app_configurations (
    id                      SERIAL PRIMARY KEY,
    platform                VARCHAR(40) NOT NULL UNIQUE,
    app_name                VARCHAR(160) NOT NULL,
    client_id               VARCHAR(255) NOT NULL,
    encrypted_client_secret  TEXT NOT NULL,
    api_version             VARCHAR(40),
    redirect_uri            TEXT NOT NULL,
    status                  VARCHAR(40) NOT NULL DEFAULT 'active',
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_api_app_config_platform ON api_app_configurations(platform);

-- 2. API Connections (Track connection status per social account)
CREATE TABLE IF NOT EXISTS api_connections (
    id                      SERIAL PRIMARY KEY,
    social_account_id       INT REFERENCES social_accounts(id) ON DELETE CASCADE,
    platform                VARCHAR(40) NOT NULL,
    external_account_id     VARCHAR(255) NOT NULL,
    account_name            VARCHAR(255) NOT NULL,
    authentication_status  VARCHAR(40) NOT NULL DEFAULT 'not_authenticated',
    connection_status       VARCHAR(40) NOT NULL DEFAULT 'disconnected',
    last_verified_at        TIMESTAMPTZ,
    connected_by            INT REFERENCES admins(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (social_account_id, platform)
);
CREATE INDEX IF NOT EXISTS idx_api_connections_account ON api_connections(social_account_id);
CREATE INDEX IF NOT EXISTS idx_api_connections_platform ON api_connections(platform);
CREATE INDEX IF NOT EXISTS idx_api_connections_status ON api_connections(connection_status, authentication_status);

-- 3. API Credentials (Secure token storage - extends oauth_tokens with more metadata)
CREATE TABLE IF NOT EXISTS api_credentials (
    id                      SERIAL PRIMARY KEY,
    connection_id           INT REFERENCES api_connections(id) ON DELETE CASCADE,
    credential_type         VARCHAR(40) NOT NULL DEFAULT 'access_token',
    encrypted_access_token  TEXT NOT NULL,
    encrypted_refresh_token TEXT,
    token_expires_at        TIMESTAMPTZ,
    refresh_supported       BOOLEAN NOT NULL DEFAULT FALSE,
    credential_status       VARCHAR(40) NOT NULL DEFAULT 'valid',
    last_refreshed_at       TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_api_credentials_connection ON api_credentials(connection_id);
CREATE INDEX IF NOT EXISTS idx_api_credentials_status ON api_credentials(credential_status);
CREATE INDEX IF NOT EXISTS idx_api_credentials_expiry ON api_credentials(token_expires_at);

-- 4. API Permissions (Track granted and required permissions)
CREATE TABLE IF NOT EXISTS api_permissions (
    id                      SERIAL PRIMARY KEY,
    connection_id           INT REFERENCES api_connections(id) ON DELETE CASCADE,
    permission_name         VARCHAR(100) NOT NULL,
    permission_status       VARCHAR(40) NOT NULL DEFAULT 'unknown',
    required_for            VARCHAR(160),
    verified_at             TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (connection_id, permission_name)
);
CREATE INDEX IF NOT EXISTS idx_api_permissions_connection ON api_permissions(connection_id);
CREATE INDEX IF NOT EXISTS idx_api_permissions_status ON api_permissions(permission_status);

-- 5. API Capabilities (Track what API endpoints are actually available)
CREATE TABLE IF NOT EXISTS api_capabilities (
    id                      SERIAL PRIMARY KEY,
    connection_id           INT REFERENCES api_connections(id) ON DELETE CASCADE,
    capability_name         VARCHAR(100) NOT NULL,
    capability_category     VARCHAR(40) NOT NULL,
    capability_status       VARCHAR(40) NOT NULL DEFAULT 'not_tested',
    verification_details    JSONB,
    last_verified_at        TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (connection_id, capability_name)
);
CREATE INDEX IF NOT EXISTS idx_api_capabilities_connection ON api_capabilities(connection_id);
CREATE INDEX IF NOT EXISTS idx_api_capabilities_category ON api_capabilities(capability_category);
CREATE INDEX IF NOT EXISTS idx_api_capabilities_status ON api_capabilities(capability_status);

-- 6. API Health Checks (Track API health status)
CREATE TABLE IF NOT EXISTS api_health_checks (
    id                      SERIAL PRIMARY KEY,
    connection_id           INT REFERENCES api_connections(id) ON DELETE CASCADE,
    health_status           VARCHAR(40) NOT NULL DEFAULT 'not_tested',
    response_code           INT,
    response_time_ms         INT,
    error_code              VARCHAR(100),
    error_message           TEXT,
    checked_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_api_health_checks_connection ON api_health_checks(connection_id);
CREATE INDEX IF NOT EXISTS idx_api_health_checks_status ON api_health_checks(health_status);
CREATE INDEX IF NOT EXISTS idx_api_health_checks_checked ON api_health_checks(checked_at DESC);

-- 7. API Sync Jobs (Track synchronization jobs)
CREATE TABLE IF NOT EXISTS api_sync_jobs (
    id                      SERIAL PRIMARY KEY,
    connection_id           INT REFERENCES api_connections(id) ON DELETE CASCADE,
    data_category           VARCHAR(40) NOT NULL,
    job_status              VARCHAR(40) NOT NULL DEFAULT 'pending',
    started_at              TIMESTAMPTZ,
    completed_at            TIMESTAMPTZ,
    records_retrieved       INT NOT NULL DEFAULT 0,
    records_updated         INT NOT NULL DEFAULT 0,
    records_failed          INT NOT NULL DEFAULT 0,
    retry_count             INT NOT NULL DEFAULT 0,
    error_message           TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_api_sync_jobs_connection ON api_sync_jobs(connection_id);
CREATE INDEX IF NOT EXISTS idx_api_sync_jobs_status ON api_sync_jobs(job_status);
CREATE INDEX IF NOT EXISTS idx_api_sync_jobs_category ON api_sync_jobs(data_category);
CREATE INDEX IF NOT EXISTS idx_api_sync_jobs_started ON api_sync_jobs(started_at DESC);

-- 8. API Sync Logs (Detailed sync job logs)
CREATE TABLE IF NOT EXISTS api_sync_logs (
    id                      SERIAL PRIMARY KEY,
    job_id                  INT REFERENCES api_sync_jobs(id) ON DELETE CASCADE,
    log_level               VARCHAR(20) NOT NULL,
    message                 TEXT NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_api_sync_logs_job ON api_sync_logs(job_id);
CREATE INDEX IF NOT EXISTS idx_api_sync_logs_level ON api_sync_logs(log_level);
CREATE INDEX IF NOT EXISTS idx_api_sync_logs_created ON api_sync_logs(created_at DESC);

-- 9. API Audit Logs (Activity tracking)
CREATE TABLE IF NOT EXISTS api_audit_logs (
    id                      SERIAL PRIMARY KEY,
    user_id                 INT REFERENCES admins(id) ON DELETE SET NULL,
    connection_id           INT REFERENCES api_connections(id) ON DELETE SET NULL,
    action                  VARCHAR(100) NOT NULL,
    details                 JSONB,
    ip_address              VARCHAR(64),
    user_agent              VARCHAR(500),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_api_audit_logs_user ON api_audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_api_audit_logs_connection ON api_audit_logs(connection_id);
CREATE INDEX IF NOT EXISTS idx_api_audit_logs_action ON api_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_api_audit_logs_created ON api_audit_logs(created_at DESC);

-- 10. API Notifications (System notifications)
CREATE TABLE IF NOT EXISTS api_notifications (
    id                      SERIAL PRIMARY KEY,
    connection_id           INT REFERENCES api_connections(id) ON DELETE SET NULL,
    notification_type       VARCHAR(40) NOT NULL,
    title                   VARCHAR(255) NOT NULL,
    message                 TEXT NOT NULL,
    status                  VARCHAR(40) NOT NULL DEFAULT 'unread',
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at                 TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_api_notifications_connection ON api_notifications(connection_id);
CREATE INDEX IF NOT EXISTS idx_api_notifications_type ON api_notifications(notification_type);
CREATE INDEX IF NOT EXISTS idx_api_notifications_status ON api_notifications(status);
CREATE INDEX IF NOT EXISTS idx_api_notifications_created ON api_notifications(created_at DESC);

-- 11. API Errors (Error tracking)
CREATE TABLE IF NOT EXISTS api_errors (
    id                      SERIAL PRIMARY KEY,
    connection_id           INT REFERENCES api_connections(id) ON DELETE SET NULL,
    endpoint                VARCHAR(255),
    http_status             INT,
    platform_error_code     VARCHAR(100),
    sanitized_message       TEXT NOT NULL,
    occurrence_time         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    retry_eligible          BOOLEAN NOT NULL DEFAULT TRUE,
    resolution_status       VARCHAR(40) NOT NULL DEFAULT 'unresolved',
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_api_errors_connection ON api_errors(connection_id);
CREATE INDEX IF NOT EXISTS idx_api_errors_status ON api_errors(resolution_status);
CREATE INDEX IF NOT EXISTS idx_api_errors_occurred ON api_errors(occurrence_time DESC);

-- 12. API Settings Configuration (Module settings)
CREATE TABLE IF NOT EXISTS api_settings (
    key                     VARCHAR(120) PRIMARY KEY,
    value                   TEXT,
    description             TEXT,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insert default settings
INSERT INTO api_settings (key, value, description) VALUES
    ('api_request_timeout', '30', 'API request timeout in seconds'),
    ('max_retry_count', '3', 'Maximum retry count for failed requests'),
    ('sync_frequency_hours', '1', 'Default sync frequency in hours'),
    ('pagination_size', '50', 'Default pagination size for API requests'),
    ('rate_limit_backoff_seconds', '60', 'Backoff time in seconds when rate limited'),
    ('enable_notifications', 'true', 'Enable API notifications')
ON CONFLICT (key) DO NOTHING;

-- Create view for API connections summary
CREATE OR REPLACE VIEW api_connections_summary AS
SELECT
    ac.id,
    ac.platform,
    ac.external_account_id,
    ac.account_name,
    ac.authentication_status,
    ac.connection_status,
    ac.last_verified_at,
    sa.followers_count,
    ac.connected_by,
    (SELECT COUNT(*) FROM api_permissions ap WHERE ap.connection_id = ac.id AND ap.permission_status = 'granted') as granted_permissions,
    (SELECT COUNT(*) FROM api_permissions ap WHERE ap.connection_id = ac.id AND ap.permission_status = 'not_granted') as missing_permissions,
    (SELECT COUNT(*) FROM api_capabilities cap WHERE cap.connection_id = ac.id AND cap.capability_status = 'enabled') as enabled_capabilities,
    (SELECT health_status FROM api_health_checks ahc WHERE ahc.connection_id = ac.id ORDER BY ahc.checked_at DESC LIMIT 1) as current_health_status,
    (SELECT checked_at FROM api_health_checks ahc WHERE ahc.connection_id = ac.id ORDER BY ahc.checked_at DESC LIMIT 1) as last_health_check
FROM api_connections ac
LEFT JOIN social_accounts sa ON ac.social_account_id = sa.id;

COMMIT;
