BEGIN;

-- Detected-post provenance + review workflow extensions (reuses detected_public_posts as the post store).
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS account_id INT REFERENCES social_accounts(id) ON DELETE SET NULL;
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS is_duplicate_of INT REFERENCES detected_public_posts(id) ON DELETE SET NULL;
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS reviewed_by INT REFERENCES admins(id) ON DELETE SET NULL;
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

-- Unavailable engagement metrics stay NULL (never fabricated zeros).
ALTER TABLE detected_public_posts ALTER COLUMN likes DROP NOT NULL;
ALTER TABLE detected_public_posts ALTER COLUMN comments DROP NOT NULL;
ALTER TABLE detected_public_posts ALTER COLUMN shares DROP NOT NULL;
ALTER TABLE detected_public_posts ALTER COLUMN impressions DROP NOT NULL;

-- One row per real platform post; duplicates are flagged, never silently merged.
CREATE UNIQUE INDEX IF NOT EXISTS uq_detected_posts_external
    ON detected_public_posts (platform, external_post_id)
    WHERE external_post_id IS NOT NULL AND data_status <> 'demo';

-- Multi-category / multi-keyword / multi-hashtag matches are preserved per post.
CREATE TABLE IF NOT EXISTS post_category_matches (
    id          SERIAL PRIMARY KEY,
    post_id     INT NOT NULL REFERENCES detected_public_posts(id) ON DELETE CASCADE,
    category_id INT NOT NULL REFERENCES issue_categories(id) ON DELETE CASCADE,
    matched_via VARCHAR(20) NOT NULL DEFAULT 'keyword',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (post_id, category_id)
);

CREATE TABLE IF NOT EXISTS post_keyword_matches (
    id           SERIAL PRIMARY KEY,
    post_id      INT NOT NULL REFERENCES detected_public_posts(id) ON DELETE CASCADE,
    keyword_id   INT REFERENCES tracked_keywords(id) ON DELETE SET NULL,
    keyword_text VARCHAR(180) NOT NULL,
    language     VARCHAR(10),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (post_id, keyword_text)
);

CREATE TABLE IF NOT EXISTS post_hashtag_matches (
    id         SERIAL PRIMARY KEY,
    post_id    INT NOT NULL REFERENCES detected_public_posts(id) ON DELETE CASCADE,
    hashtag    VARCHAR(180) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (post_id, hashtag)
);
CREATE INDEX IF NOT EXISTS idx_post_hashtag_matches_tag ON post_hashtag_matches (hashtag);

CREATE TABLE IF NOT EXISTS post_media (
    id          SERIAL PRIMARY KEY,
    post_id     INT NOT NULL REFERENCES detected_public_posts(id) ON DELETE CASCADE,
    media_type  VARCHAR(20) NOT NULL DEFAULT 'image',
    url         TEXT NOT NULL,
    preview_url TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (post_id, url)
);

CREATE TABLE IF NOT EXISTS post_engagement_snapshots (
    id          SERIAL PRIMARY KEY,
    post_id     INT NOT NULL REFERENCES detected_public_posts(id) ON DELETE CASCADE,
    likes       INT NOT NULL DEFAULT 0,
    comments    INT NOT NULL DEFAULT 0,
    shares      INT NOT NULL DEFAULT 0,
    views       INT NOT NULL DEFAULT 0,
    captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_post_engagement_snapshots_post ON post_engagement_snapshots (post_id, captured_at DESC);
ALTER TABLE post_engagement_snapshots ALTER COLUMN likes DROP NOT NULL;
ALTER TABLE post_engagement_snapshots ALTER COLUMN comments DROP NOT NULL;
ALTER TABLE post_engagement_snapshots ALTER COLUMN shares DROP NOT NULL;
ALTER TABLE post_engagement_snapshots ALTER COLUMN views DROP NOT NULL;

CREATE TABLE IF NOT EXISTS post_review_history (
    id          SERIAL PRIMARY KEY,
    post_id     INT NOT NULL REFERENCES detected_public_posts(id) ON DELETE CASCADE,
    admin_id    INT REFERENCES admins(id) ON DELETE SET NULL,
    from_status VARCHAR(30),
    to_status   VARCHAR(30) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS post_notes (
    id         SERIAL PRIMARY KEY,
    post_id    INT NOT NULL REFERENCES detected_public_posts(id) ON DELETE CASCADE,
    admin_id   INT REFERENCES admins(id) ON DELETE SET NULL,
    note       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS monitoring_jobs (
    id           SERIAL PRIMARY KEY,
    platform     VARCHAR(40) NOT NULL,
    status       VARCHAR(20) NOT NULL DEFAULT 'running',
    posts_found  INT NOT NULL DEFAULT 0,
    posts_new    INT NOT NULL DEFAULT 0,
    posts_updated INT NOT NULL DEFAULT 0,
    message      TEXT,
    triggered_by INT REFERENCES admins(id) ON DELETE SET NULL,
    started_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at  TIMESTAMPTZ
);

-- Official government / public-source updates. Always carry a real source URL.
CREATE TABLE IF NOT EXISTS government_updates (
    id             SERIAL PRIMARY KEY,
    title          VARCHAR(255) NOT NULL,
    summary        TEXT,
    source_name    VARCHAR(160) NOT NULL,
    source_url     TEXT NOT NULL,
    category_id    INT REFERENCES issue_categories(id) ON DELETE SET NULL,
    published_date DATE,
    data_status    VARCHAR(20) NOT NULL DEFAULT 'synced',
    created_by     INT REFERENCES admins(id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS issue_timeline (
    id          SERIAL PRIMARY KEY,
    category_id INT REFERENCES issue_categories(id) ON DELETE CASCADE,
    event_type  VARCHAR(30) NOT NULL DEFAULT 'manual',
    title       VARCHAR(255) NOT NULL,
    description TEXT,
    event_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    source_url  TEXT,
    post_id     INT REFERENCES detected_public_posts(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_issue_timeline_category ON issue_timeline (category_id, event_at DESC);

-- 25 Sri Lankan districts with province + coordinates (for the distribution map).
CREATE TABLE IF NOT EXISTS districts (
    id       SERIAL PRIMARY KEY,
    slug     VARCHAR(60) NOT NULL UNIQUE,
    name_en  VARCHAR(80) NOT NULL,
    name_ta  VARCHAR(120) NOT NULL,
    name_si  VARCHAR(120) NOT NULL,
    province VARCHAR(60) NOT NULL,
    lat      NUMERIC(8,5) NOT NULL,
    lng      NUMERIC(8,5) NOT NULL
);

INSERT INTO districts (slug, name_en, name_ta, name_si, province, lat, lng) VALUES
    ('colombo',       'Colombo',       'கொழும்பு',          'කොළඹ',          'Western',       6.92710, 79.86120),
    ('gampaha',       'Gampaha',       'கம்பஹா',           'ගම්පහ',          'Western',       7.08730, 80.01440),
    ('kalutara',      'Kalutara',      'களுத்துறை',         'කළුතර',          'Western',       6.58540, 79.96070),
    ('kandy',         'Kandy',         'கண்டி',             'මහනුවර',         'Central',       7.29060, 80.63370),
    ('matale',        'Matale',        'மாத்தளை',           'මාතලේ',          'Central',       7.46750, 80.62340),
    ('nuwara-eliya',  'Nuwara Eliya',  'நுவரெலியா',         'නුවරඑළිය',       'Central',       6.94970, 80.78910),
    ('galle',         'Galle',         'காலி',              'ගාල්ල',          'Southern',      6.05350, 80.22100),
    ('matara',        'Matara',        'மாத்தறை',           'මාතර',           'Southern',      5.95490, 80.55500),
    ('hambantota',    'Hambantota',    'அம்பாந்தோட்டை',     'හම්බන්තොට',      'Southern',      6.12410, 81.11850),
    ('jaffna',        'Jaffna',        'யாழ்ப்பாணம்',        'යාපනය',          'Northern',      9.66150, 80.02550),
    ('kilinochchi',   'Kilinochchi',   'கிளிநொச்சி',         'කිලිනොච්චි',     'Northern',      9.38030, 80.37700),
    ('mannar',        'Mannar',        'மன்னார்',           'මන්නාරම',        'Northern',      8.98100, 79.90440),
    ('vavuniya',      'Vavuniya',      'வவுனியா',           'වවුනියාව',       'Northern',      8.75140, 80.49710),
    ('mullaitivu',    'Mullaitivu',    'முல்லைத்தீவு',       'මුලතිව්',        'Northern',      9.26710, 80.81420),
    ('batticaloa',    'Batticaloa',    'மட்டக்களப்பு',       'මඩකලපුව',        'Eastern',       7.71020, 81.69240),
    ('ampara',        'Ampara',        'அம்பாறை',           'අම්පාර',         'Eastern',       7.29100, 81.67240),
    ('trincomalee',   'Trincomalee',   'திருகோணமலை',        'ත්‍රිකුණාමලය',    'Eastern',       8.58740, 81.21520),
    ('kurunegala',    'Kurunegala',    'குருணாகல்',         'කුරුණෑගල',       'North Western', 7.48630, 80.36230),
    ('puttalam',      'Puttalam',      'புத்தளம்',          'පුත්තලම',        'North Western', 8.03620, 79.82830),
    ('anuradhapura',  'Anuradhapura',  'அனுராதபுரம்',       'අනුරාධපුරය',     'North Central', 8.31140, 80.40370),
    ('polonnaruwa',   'Polonnaruwa',   'பொலன்னறுவை',        'පොළොන්නරුව',     'North Central', 7.94030, 81.01880),
    ('badulla',       'Badulla',       'பதுளை',             'බදුල්ල',         'Uva',           6.99340, 81.05500),
    ('monaragala',    'Monaragala',    'மொனராகலை',          'මොණරාගල',        'Uva',           6.87280, 81.35070),
    ('ratnapura',     'Ratnapura',     'இரத்தினபுரி',        'රත්නපුර',        'Sabaragamuwa',  6.68280, 80.39920),
    ('kegalle',       'Kegalle',       'கேகாலை',            'කෑගල්ල',         'Sabaragamuwa',  7.25130, 80.34640)
ON CONFLICT (slug) DO NOTHING;

-- Backfill match rows for posts already collected (idempotent).
INSERT INTO post_hashtag_matches (post_id, hashtag)
SELECT DISTINCT d.id, lower(m[1])
FROM detected_public_posts d
CROSS JOIN LATERAL regexp_matches(d.content, '#([^\s[:punct:]]+)', 'g') AS m
ON CONFLICT (post_id, hashtag) DO NOTHING;

INSERT INTO post_keyword_matches (post_id, keyword_id, keyword_text)
SELECT d.id, k.id, k.keyword
FROM detected_public_posts d JOIN tracked_keywords k ON d.content ILIKE '%' || k.keyword || '%'
ON CONFLICT (post_id, keyword_text) DO NOTHING;

INSERT INTO post_keyword_matches (post_id, keyword_text, language)
SELECT d.id, ik.keyword, ik.language
FROM detected_public_posts d JOIN issue_keywords ik ON d.content ILIKE '%' || ik.keyword || '%'
ON CONFLICT (post_id, keyword_text) DO NOTHING;

INSERT INTO post_category_matches (post_id, category_id, matched_via)
SELECT d.id, d.category_id, 'explicit' FROM detected_public_posts d WHERE d.category_id IS NOT NULL
ON CONFLICT (post_id, category_id) DO NOTHING;

INSERT INTO post_category_matches (post_id, category_id, matched_via)
SELECT DISTINCT d.id, ik.category_id, 'keyword'
FROM detected_public_posts d JOIN issue_keywords ik ON d.content ILIKE '%' || ik.keyword || '%'
ON CONFLICT (post_id, category_id) DO NOTHING;

COMMIT;