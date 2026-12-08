-- 002_demo_seed.sql — Clearly-labeled Demo Mode seed data for development & testing.
-- Never present demo rows (is_demo = TRUE) as live account data.

INSERT INTO roles (slug, name, description) VALUES
('super_admin', 'Super Admin', 'Full platform access, user & role management, API credentials'),
('admin', 'Campaign Admin', 'Manage accounts, content, monitoring and analytics'),
('editor', 'Content Editor', 'Create drafts, manage calendar and respond to comments'),
('viewer', 'Analyst Viewer', 'Read-only access to dashboards, analytics and reports')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO permissions (slug, name, module) VALUES
('dashboard.view', 'View Executive Dashboard', 'Overview'),
('accounts.manage', 'Connect & Sync Social Accounts', 'Social Media Management'),
('posts.create', 'Create & Edit Posts', 'Social Media Management'),
('posts.approve', 'Approve & Schedule Posts', 'Social Media Management'),
('monitoring.manage', 'Manage Tracked Leaders & Keywords', 'Monitoring'),
('analytics.export', 'Export Analytics & Growth Reports', 'Analytics & Reports'),
('users.manage', 'Manage Admin Users & Roles', 'Settings'),
('settings.manage', 'Modify System Settings', 'Settings')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.slug = 'super_admin'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.slug <> 'users.manage' WHERE r.slug = 'admin'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.slug IN ('dashboard.view', 'posts.create', 'analytics.export') WHERE r.slug = 'editor'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON p.slug IN ('dashboard.view') WHERE r.slug = 'viewer'
ON CONFLICT DO NOTHING;

INSERT INTO admins (name, email, password_hash, role, role_id, is_active)
SELECT 'Arjun Verma', 'admin@demo.com', crypt('admin123', gen_salt('bf')), 'super_admin', r.id, TRUE
FROM roles r WHERE r.slug = 'super_admin'
ON CONFLICT (email) DO NOTHING;

INSERT INTO social_platforms (slug, name, api_provider, supports_demographics, supports_countries, supports_active_times, notes) VALUES
('facebook', 'Facebook', 'Meta Graph API (pages_read_engagement, read_insights)', TRUE, TRUE, TRUE, 'Requires Page Access Token and approved pages_read_engagement + read_insights permissions.'),
('instagram', 'Instagram', 'Meta Graph API (instagram_basic, instagram_manage_insights)', TRUE, TRUE, TRUE, 'Available for Business/Creator accounts linked to a Facebook Page.'),
('youtube', 'YouTube', 'YouTube Data API v3 + YouTube Analytics API', TRUE, TRUE, FALSE, 'Demographics & watch time require yt-analytics.readonly OAuth scope.'),
('linkedin', 'LinkedIn', 'LinkedIn Community Management API', FALSE, TRUE, FALSE, 'Age demographics are not supplied by standard Organization Page Analytics APIs.'),
('tiktok', 'TikTok', 'TikTok Display & Research / Business API', FALSE, TRUE, TRUE, 'Audience age breakdowns require TikTok Business Insights approval.')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO app_settings (key, value) VALUES
('app_name', 'PolityWatch — Political Social Media Command Center'),
('timezone', 'UTC'),
('date_format', 'MMM d, yyyy'),
('demo_mode', 'true'),
('monitoring_frequency_minutes', '30')
ON CONFLICT (key) DO NOTHING;

-- Demo Social Accounts (5 platforms)
INSERT INTO social_accounts (id, platform_id, platform, platform_account_id, account_name, handle, status, followers_count, following_count, posts_count, scopes, is_demo, last_synced_at, connected_at)
SELECT 1, p.id, 'facebook', 'fb_demo_101', 'National Civic Forum Official', '@NationalCivicForum', 'connected', 428600, 112, 1240, 'pages_read_engagement,read_insights', TRUE, NOW() - INTERVAL '18 minutes', NOW() - INTERVAL '180 days'
FROM social_platforms p WHERE p.slug = 'facebook'
ON CONFLICT (id) DO NOTHING;

INSERT INTO social_accounts (id, platform_id, platform, platform_account_id, account_name, handle, status, followers_count, following_count, posts_count, scopes, is_demo, last_synced_at, connected_at)
SELECT 2, p.id, 'instagram', 'ig_demo_102', 'Civic Youth Coalition', '@civicyouth.official', 'connected', 312450, 248, 864, 'instagram_basic,instagram_manage_insights', TRUE, NOW() - INTERVAL '22 minutes', NOW() - INTERVAL '160 days'
FROM social_platforms p WHERE p.slug = 'instagram'
ON CONFLICT (id) DO NOTHING;

INSERT INTO social_accounts (id, platform_id, platform, platform_account_id, account_name, handle, status, followers_count, following_count, posts_count, scopes, is_demo, last_synced_at, connected_at)
SELECT 3, p.id, 'youtube', 'yt_demo_103', 'PolityWatch Broadcast', '@PolityWatchTV', 'connected', 264900, 14, 412, 'youtube.readonly,yt-analytics.readonly', TRUE, NOW() - INTERVAL '14 minutes', NOW() - INTERVAL '220 days'
FROM social_platforms p WHERE p.slug = 'youtube'
ON CONFLICT (id) DO NOTHING;

INSERT INTO social_accounts (id, platform_id, platform, platform_account_id, account_name, handle, status, followers_count, following_count, posts_count, scopes, is_demo, last_synced_at, connected_at)
SELECT 4, p.id, 'linkedin', 'li_demo_104', 'Institute for Public Policy', 'company/public-policy-inst', 'connected', 148200, 86, 530, 'r_organization_social,rw_organization_admin', TRUE, NOW() - INTERVAL '35 minutes', NOW() - INTERVAL '140 days'
FROM social_platforms p WHERE p.slug = 'linkedin'
ON CONFLICT (id) DO NOTHING;

INSERT INTO social_accounts (id, platform_id, platform, platform_account_id, account_name, handle, status, followers_count, following_count, posts_count, scopes, is_demo, last_synced_at, connected_at)
SELECT 5, p.id, 'tiktok', 'tt_demo_105', 'Civic Pulse Shorts', '@civicpulse', 'connected', 198350, 42, 318, 'user.info.basic,video.list', TRUE, NOW() - INTERVAL '27 minutes', NOW() - INTERVAL '95 days'
FROM social_platforms p WHERE p.slug = 'tiktok'
ON CONFLICT (id) DO NOTHING;

SELECT setval('social_accounts_id_seq', GREATEST((SELECT COALESCE(MAX(id), 1) FROM social_accounts), 5));

-- 90 days of realistic historical follower_growth, audience_snapshots & engagement_analytics
INSERT INTO follower_growth (account_id, platform, recorded_date, new_followers, unfollows, net_growth, total_followers, is_demo)
SELECT
    a.id,
    a.platform,
    d::date,
    (120 + ((extract(doy from d)::int * 17 + a.id * 43) % 260))::int AS new_followers,
    (18 + ((extract(doy from d)::int * 7 + a.id * 11) % 55))::int AS unfollows,
    (120 + ((extract(doy from d)::int * 17 + a.id * 43) % 260) - (18 + ((extract(doy from d)::int * 7 + a.id * 11) % 55)))::int AS net_growth,
    GREATEST(1000, a.followers_count - ((CURRENT_DATE - d::date) * (95 + a.id * 22))) AS total_followers,
    TRUE
FROM social_accounts a
CROSS JOIN generate_series(CURRENT_DATE - INTERVAL '89 days', CURRENT_DATE, INTERVAL '1 day') AS d
WHERE a.is_demo = TRUE
ON CONFLICT (account_id, recorded_date) DO NOTHING;

INSERT INTO engagement_analytics (account_id, platform, recorded_date, likes, comments, shares, saves, reactions, reach, impressions, video_views, engagement_rate, denominator_type, is_demo)
SELECT
    a.id,
    a.platform,
    d::date,
    (950 + ((extract(doy from d)::int * 131 + a.id * 211) % 2400))::bigint AS likes,
    (140 + ((extract(doy from d)::int * 29 + a.id * 47) % 420))::bigint AS comments,
    (85 + ((extract(doy from d)::int * 19 + a.id * 31) % 260))::bigint AS shares,
    CASE WHEN a.platform = 'instagram' THEN (110 + ((extract(doy from d)::int * 13) % 190))::bigint ELSE NULL END AS saves,
    CASE WHEN a.platform IN ('facebook', 'linkedin') THEN (310 + ((extract(doy from d)::int * 23) % 540))::bigint ELSE NULL END AS reactions,
    (18500 + ((extract(doy from d)::int * 977 + a.id * 1450) % 28000))::bigint AS reach,
    (26400 + ((extract(doy from d)::int * 1240 + a.id * 2100) % 41000))::bigint AS impressions,
    CASE WHEN a.platform IN ('facebook', 'youtube', 'tiktok', 'instagram') THEN (8400 + ((extract(doy from d)::int * 613 + a.id * 900) % 19500))::bigint ELSE NULL END AS video_views,
    ROUND((3.4 + (((extract(doy from d)::int + a.id * 3) % 28) * 0.12))::numeric, 2) AS engagement_rate,
    'reach',
    TRUE
FROM social_accounts a
CROSS JOIN generate_series(CURRENT_DATE - INTERVAL '89 days', CURRENT_DATE, INTERVAL '1 day') AS d
WHERE a.is_demo = TRUE
ON CONFLICT (account_id, recorded_date) DO NOTHING;

INSERT INTO audience_snapshots (
    account_id, platform, snapshot_date, followers, likes, page_likes, reactions, comments, shares, saves,
    reach, impressions, video_views, reel_views, watch_time_minutes, avg_view_duration_seconds,
    page_views, profile_views, engagement_rate, is_demo
)
SELECT
    e.account_id,
    e.platform,
    e.recorded_date,
    fg.total_followers,
    e.likes,
    CASE WHEN e.platform = 'facebook' THEN fg.total_followers - 4200 ELSE NULL END,
    e.reactions,
    e.comments,
    e.shares,
    e.saves,
    e.reach,
    e.impressions,
    e.video_views,
    CASE WHEN e.platform = 'instagram' THEN (e.video_views * 0.82)::bigint ELSE NULL END,
    CASE WHEN e.platform = 'youtube' THEN (e.video_views * 3.4)::bigint ELSE NULL END,
    CASE WHEN e.platform = 'youtube' THEN 214 ELSE NULL END,
    CASE WHEN e.platform = 'linkedin' THEN (e.impressions * 0.18)::bigint ELSE NULL END,
    CASE WHEN e.platform = 'tiktok' THEN (e.impressions * 0.09)::bigint ELSE NULL END,
    e.engagement_rate,
    TRUE
FROM engagement_analytics e
JOIN follower_growth fg ON fg.account_id = e.account_id AND fg.recorded_date = e.recorded_date
WHERE e.is_demo = TRUE
ON CONFLICT (account_id, snapshot_date) DO NOTHING;

-- Audience Age Distribution (only platforms whose APIs expose demographics: facebook, instagram, youtube)
INSERT INTO audience_demographics (account_id, platform, snapshot_date, age_group, audience_count, percentage, is_authorized, is_demo)
SELECT a.id, a.platform, CURRENT_DATE, v.age_group, ROUND(a.followers_count * (v.pct / 100.0))::bigint, v.pct, TRUE, TRUE
FROM social_accounts a
CROSS JOIN (VALUES
    ('13-17', 4.2),
    ('18-24', 22.8),
    ('25-34', 34.6),
    ('35-44', 21.4),
    ('45-54', 11.2),
    ('55+', 5.8)
) AS v(age_group, pct)
WHERE a.platform IN ('facebook', 'instagram', 'youtube') AND a.is_demo = TRUE
ON CONFLICT (account_id, snapshot_date, age_group) DO NOTHING;

-- Audience Countries (Top 10 across platforms)
INSERT INTO audience_countries (account_id, platform, snapshot_date, country_code, country_name, audience_count, percentage, growth_pct, is_demo)
SELECT a.id, a.platform, CURRENT_DATE, c.code, c.cname, ROUND(a.followers_count * (c.pct / 100.0))::bigint, c.pct, c.growth, TRUE
FROM social_accounts a
CROSS JOIN (VALUES
    ('IN', 'India', 38.4, 14.2),
    ('US', 'United States', 18.6, 8.9),
    ('GB', 'United Kingdom', 9.4, 6.4),
    ('CA', 'Canada', 6.8, 7.1),
    ('AU', 'Australia', 5.7, 5.8),
    ('DE', 'Germany', 4.9, 4.3),
    ('AE', 'United Arab Emirates', 4.5, 11.6),
    ('SG', 'Singapore', 4.2, 9.2),
    ('FR', 'France', 3.9, 3.7),
    ('JP', 'Japan', 3.6, 5.1)
) AS c(code, cname, pct, growth)
WHERE a.is_demo = TRUE
ON CONFLICT (account_id, snapshot_date, country_code) DO NOTHING;

-- Audience Activity Heatmap (Mon=1..Sun=7, 12 AM..11 PM => hours 0..23)
INSERT INTO audience_activity (account_id, platform, day_of_week, hour_slot, active_score, engagement_count, is_demo)
SELECT
    a.id,
    a.platform,
    dow,
    hr,
    LEAST(100, GREATEST(8,
        CASE
            WHEN a.platform = 'facebook' AND hr BETWEEN 8 AND 10 THEN 82
            WHEN a.platform = 'instagram' AND hr BETWEEN 18 AND 20 THEN 88
            WHEN a.platform = 'youtube' AND hr BETWEEN 19 AND 22 THEN 85
            WHEN a.platform = 'tiktok' AND hr BETWEEN 17 AND 21 THEN 86
            WHEN a.platform = 'linkedin' AND hr BETWEEN 9 AND 11 THEN 79
            WHEN hr BETWEEN 0 AND 5 THEN 10
            WHEN hr BETWEEN 12 AND 14 THEN 56
            WHEN hr BETWEEN 18 AND 21 THEN 68
            ELSE 32
        END
        + CASE WHEN dow IN (2, 3, 4) THEN 10 WHEN dow = 7 THEN 6 ELSE 2 END
        + ((a.id * 5 + dow * 3 + hr * 7) % 9)
    ))::int AS active_score,
    (25 + (hr * 9) + (dow * 14) + (a.id * 17))::int AS engagement_count,
    TRUE
FROM social_accounts a
CROSS JOIN generate_series(1, 7) AS dow
CROSS JOIN generate_series(0, 23) AS hr
WHERE a.is_demo = TRUE
ON CONFLICT (account_id, day_of_week, hour_slot) DO NOTHING;

-- Post Performance Over Time Snapshots (15m, 30m, 1h, 3h, 6h, 12h, 24h, 48h, 7d)
INSERT INTO post_analytics (published_post_id, platform, interval_label, snapshot_date, likes, comments, shares, saves, reach, impressions, video_views, engagement_rate, is_demo)
SELECT
    pp.id,
    pp.platform,
    iv.label,
    pp.published_at::date,
    ROUND(pp.likes * iv.ratio)::bigint,
    ROUND(pp.comments * iv.ratio)::bigint,
    ROUND(pp.shares * iv.ratio)::bigint,
    CASE WHEN pp.saves IS NOT NULL THEN ROUND(pp.saves * iv.ratio)::bigint ELSE NULL END,
    CASE WHEN pp.reach IS NOT NULL THEN ROUND(pp.reach * iv.ratio)::bigint ELSE NULL END,
    CASE WHEN pp.impressions IS NOT NULL THEN ROUND(pp.impressions * iv.ratio)::bigint ELSE NULL END,
    CASE WHEN pp.video_views IS NOT NULL THEN ROUND(pp.video_views * iv.ratio)::bigint ELSE NULL END,
    pp.engagement_rate,
    TRUE
FROM published_posts pp
CROSS JOIN (VALUES
    ('15m', 0.06), ('30m', 0.12), ('1h', 0.22), ('3h', 0.41),
    ('6h', 0.58), ('12h', 0.74), ('24h', 0.86), ('48h', 0.94), ('7d', 1.00)
) AS iv(label, ratio)
WHERE pp.is_demo = TRUE
ON CONFLICT DO NOTHING;

-- Demo Published Posts
INSERT INTO published_posts (id, account_id, platform, post_url, description, likes, comments, shares, saves, reactions, reach, impressions, video_views, engagement_rate, is_demo, published_at)
VALUES
(1, 1, 'facebook', 'https://facebook.com/example/posts/101', 'Townhall highlights: Clean energy transition roadmap & regional infrastructure bill briefing.', 18420, 1940, 2810, NULL, 21100, 312000, 428000, 146000, 7.42, TRUE, NOW() - INTERVAL '2 days'),
(2, 2, 'instagram', 'https://instagram.com/p/demo202', '60-second explainer: Youth voter registration milestones across metro constituencies.', 24180, 1620, 3490, 2940, NULL, 284000, 391000, 219000, 10.31, TRUE, NOW() - INTERVAL '4 days'),
(3, 3, 'youtube', 'https://youtube.com/watch?v=demo303', 'Full Keynote Address: Economic Growth & Digital Governance Summit 2026.', 15900, 2310, 1420, NULL, NULL, 410000, 560000, 389000, 4.79, TRUE, NOW() - INTERVAL '6 days'),
(4, 4, 'linkedin', 'https://linkedin.com/feed/update/demo404', 'Policy Whitepaper: Public-Private Partnerships for Rural Broadband Expansion.', 6840, 495, 1180, NULL, 7120, 118000, 164000, NULL, 7.22, TRUE, NOW() - INTERVAL '8 days'),
(5, 5, 'tiktok', 'https://tiktok.com/@civicpulse/video/demo505', 'Behind the scenes from Parliament briefing — 3 key takeaways from today''s session.', 31200, 2840, 4120, NULL, NULL, 495000, 612000, 472000, 7.71, TRUE, NOW() - INTERVAL '10 days'),
(6, 2, 'instagram', 'https://instagram.com/p/demo606', 'Infographic carousel: Healthcare budget breakdown & district clinic targets.', 14290, 980, 2140, 3810, NULL, 196000, 251000, NULL, 10.83, TRUE, NOW() - INTERVAL '14 days')
ON CONFLICT (id) DO NOTHING;

SELECT setval('published_posts_id_seq', GREATEST((SELECT COALESCE(MAX(id), 1) FROM published_posts), 6));

-- Demo Tracked Leaders, Keywords, Detected Posts, Notifications, Sync Logs & Audit Logs
INSERT INTO tracked_leaders (id, name, party, position, country, is_active) VALUES
(1, 'Vikramaditya Rao', 'Civic Progressive Party', 'Minister of Urban Infrastructure', 'India', TRUE),
(2, 'Meera Deshmukh', 'Democratic Reform Alliance', 'Parliamentary Spokesperson', 'India', TRUE),
(3, 'Rohan Kulkarni', 'National Unity Front', 'Youth Wing Chairperson', 'India', TRUE)
ON CONFLICT (id) DO NOTHING;
SELECT setval('tracked_leaders_id_seq', GREATEST((SELECT COALESCE(MAX(id), 1) FROM tracked_leaders), 3));

INSERT INTO tracked_keywords (id, leader_id, keyword, platform, is_active) VALUES
(1, 1, 'CleanEnergyBill', 'facebook', TRUE),
(2, 2, 'DigitalGovernance', 'youtube', TRUE),
(3, 3, 'YouthVote2026', 'instagram', TRUE)
ON CONFLICT (id) DO NOTHING;
SELECT setval('tracked_keywords_id_seq', GREATEST((SELECT COALESCE(MAX(id), 1) FROM tracked_keywords), 3));

INSERT INTO detected_public_posts (id, leader_id, keyword_id, platform, author_name, author_handle, content, post_url, sentiment, status, likes, comments, shares, impressions, published_at, detected_at) VALUES
(1, 1, 1, 'facebook', 'Civic Observer Daily', '@civicobserver', 'Strong public support for the CleanEnergyBill grid modernization targets announced this morning.', 'https://facebook.com/example/pub/1', 'positive', 'verified', 1420, 184, 312, 28400, NOW() - INTERVAL '3 hours', NOW() - INTERVAL '2 hours'),
(2, 2, 2, 'youtube', 'Policy Forum Live', '@policyforum', 'Debate highlights covering DigitalGovernance transparency standards and municipal open data.', 'https://youtube.com/watch?v=pub2', 'neutral', 'new', 860, 145, 92, 19200, NOW() - INTERVAL '7 hours', NOW() - INTERVAL '6 hours'),
(3, 3, 3, 'instagram', 'Metro Youth Network', '@metroyouth', 'Record turnout at campus townhall discussing #YouthVote2026 initiatives.', 'https://instagram.com/p/pub3', 'positive', 'verified', 3120, 290, 415, 44500, NOW() - INTERVAL '1 day', NOW() - INTERVAL '22 hours')
ON CONFLICT (id) DO NOTHING;
SELECT setval('detected_public_posts_id_seq', GREATEST((SELECT COALESCE(MAX(id), 1) FROM detected_public_posts), 3));

INSERT INTO sync_logs (account_id, platform, status, records_synced, rate_limit_remaining, started_at, finished_at)
SELECT id, platform, 'success', 42, 180, NOW() - INTERVAL '25 minutes', NOW() - INTERVAL '24 minutes'
FROM social_accounts WHERE is_demo = TRUE;

INSERT INTO notifications (type, title, message, link, is_read, created_at) VALUES
('sync', 'Demo Mode Active', 'Showing clearly-labeled sample data. Connect official OAuth tokens in Social Media Accounts for live metrics.', '/accounts', FALSE, NOW() - INTERVAL '15 minutes'),
('monitoring', 'Spike in #CleanEnergyBill mentions', 'Detected +38% engagement across Facebook and YouTube in the last 6 hours.', '/detected', FALSE, NOW() - INTERVAL '2 hours'),
('approval', '2 Posts Awaiting Approval', 'Scheduled campaign drafts require reviewer sign-off before publishing.', '/approvals', FALSE, NOW() - INTERVAL '4 hours')
ON CONFLICT DO NOTHING;

INSERT INTO admin_activity_logs (action, entity_type, description, created_at) VALUES
('monitoring.sync', 'social_account', 'Synchronized demo metrics for 5 social platforms', NOW() - INTERVAL '24 minutes'),
('post.publish', 'published_post', 'Published "Townhall highlights: Clean energy transition roadmap" on Facebook', NOW() - INTERVAL '2 days'),
('post.approve', 'social_post', 'Approved Instagram reel "Youth voter registration milestones"', NOW() - INTERVAL '4 days'),
('monitoring.alert', 'keyword', 'Keyword alert triggered for #CleanEnergyBill', NOW() - INTERVAL '6 hours');
