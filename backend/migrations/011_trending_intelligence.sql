BEGIN;

-- Repair schema drift: older databases may lack post_analytics.interval_label used by the demo seed.
ALTER TABLE post_analytics ADD COLUMN IF NOT EXISTS interval_label VARCHAR(20);

-- 12 multilingual public-issue categories (English / Tamil / Sinhala).
CREATE TABLE IF NOT EXISTS issue_categories (
    id          SERIAL PRIMARY KEY,
    slug        VARCHAR(80) NOT NULL UNIQUE,
    name_en     VARCHAR(160) NOT NULL,
    name_ta     VARCHAR(200) NOT NULL,
    name_si     VARCHAR(200) NOT NULL,
    description TEXT,
    sort_order  INT NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO issue_categories (slug, name_en, name_ta, name_si, description, sort_order) VALUES
    ('population',        'Population',                        'மக்கள்தொகை',                          'ජනගහනය',                        'Demographics, migration, population policy.', 1),
    ('poverty',           'Poverty',                           'வறுமை',                              'දරිද්‍රතාවය',                     'Income insecurity, cost of living, social protection.', 2),
    ('welfare',           'Welfare & Social Issues',           'சமூக நலன்',                          'සුබසාධනය සහ සමාජ ගැටලු',           'Social welfare, vulnerable groups, community issues.', 3),
    ('housing',           'Housing & Household Issues',        'வீட்டுவசதி',                          'නිවාස සහ ගෘහස්ථ ගැටලු',           'Housing, utilities, household livelihoods.', 4),
    ('education',         'Education',                         'கல்வி',                              'අධ්‍යාපනය',                       'Schools, universities, exams, education policy.', 5),
    ('health',            'Health',                            'சுகாதாரம்',                          'සෞඛ්‍යය',                        'Hospitals, medicines, public health.', 6),
    ('economy',           'Economy',                           'பொருளாதாரம்',                        'ආර්ථිකය',                        'Jobs, prices, taxes, business, debt.', 7),
    ('agriculture',       'Agriculture & Fisheries',           'விவசாயம் மற்றும் மீன்பிடி',            'කෘෂිකර්මය සහ ධීවර',               'Farming, fisheries, fertilizer, rural livelihoods.', 8),
    ('water',             'Water Resources & Irrigation',      'நீர்வளமும் நீர்ப்பாசனமும்',           'ජල සම්පත් සහ වාරිමාර්ග',           'Drinking water, irrigation, water management.', 9),
    ('land-environment',  'Land, Environment & Disaster',      'காணி சுற்றுச்சூழல் அனர்த்தம்',        'ඉඩම් පරිසරය සහ ආපදා',             'Land rights, environment, floods, disasters.', 10),
    ('infrastructure',    'Infrastructure & Connectivity',     'உட்கட்டமைப்பு',                       'යටිතල පහසුකම්',                   'Roads, transport, power, telecom, internet.', 11),
    ('governance',        'Governance, Elections & Civil Society', 'ஆளுகை தேர்தல் குடிமைச் சமூகம்',    'පාලනය මැතිවරණ සහ සිවිල් සමාජය',   'Governance, elections, accountability, civic issues.', 12)
ON CONFLICT (slug) DO NOTHING;

-- Category-scoped keyword dictionary (multilingual seed terms used for matching collected posts).
CREATE TABLE IF NOT EXISTS issue_keywords (
    id          SERIAL PRIMARY KEY,
    category_id INT NOT NULL REFERENCES issue_categories(id) ON DELETE CASCADE,
    keyword     VARCHAR(180) NOT NULL,
    language    VARCHAR(10) NOT NULL DEFAULT 'en',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (category_id, keyword)
);

-- Category-scoped hashtag dictionary.
CREATE TABLE IF NOT EXISTS issue_hashtags (
    id          SERIAL PRIMARY KEY,
    category_id INT NOT NULL REFERENCES issue_categories(id) ON DELETE CASCADE,
    hashtag     VARCHAR(180) NOT NULL,
    language    VARCHAR(10) NOT NULL DEFAULT 'en',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (category_id, hashtag)
);

-- Link existing monitoring entities to categories.
ALTER TABLE tracked_keywords ADD COLUMN IF NOT EXISTS category_id INT REFERENCES issue_categories(id) ON DELETE SET NULL;
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS category_id INT REFERENCES issue_categories(id) ON DELETE SET NULL;

-- Data authenticity + provenance for collected posts.
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS data_status VARCHAR(20) NOT NULL DEFAULT 'synced';
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS external_post_id VARCHAR(190);
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS source_name VARCHAR(160);
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS language VARCHAR(10);
ALTER TABLE detected_public_posts ADD COLUMN IF NOT EXISTS district VARCHAR(120);

-- Mark the bundled demo seed posts as DEMO so they are never mixed into live trend stats.
UPDATE detected_public_posts SET data_status = 'demo' WHERE post_url LIKE '%example%' OR post_url LIKE '%pub1%' OR post_url LIKE '%pub2%' OR post_url LIKE '%pub3%';

-- Precomputed trend snapshots (sample size + collection period always recorded).
CREATE TABLE IF NOT EXISTS trend_snapshots (
    id           SERIAL PRIMARY KEY,
    entity_type  VARCHAR(20) NOT NULL,
    entity_key   VARCHAR(190) NOT NULL,
    platform     VARCHAR(40),
    period_start TIMESTAMPTZ NOT NULL,
    period_end   TIMESTAMPTZ NOT NULL,
    post_count   INT NOT NULL DEFAULT 0,
    engagement   BIGINT NOT NULL DEFAULT 0,
    sample_size  INT NOT NULL DEFAULT 0,
    computed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_trend_snapshots_entity ON trend_snapshots (entity_type, entity_key, period_end DESC);

-- Public meetings / rallies referenced in collected content or entered by admins.
CREATE TABLE IF NOT EXISTS public_meetings (
    id           SERIAL PRIMARY KEY,
    title        VARCHAR(255) NOT NULL,
    description  TEXT,
    organizer    VARCHAR(255),
    category_id  INT REFERENCES issue_categories(id) ON DELETE SET NULL,
    location     VARCHAR(255),
    district     VARCHAR(120),
    meeting_date DATE,
    meeting_time TIME,
    source_url   TEXT,
    data_status  VARCHAR(20) NOT NULL DEFAULT 'demo',
    created_by   INT REFERENCES admins(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS meeting_sources (
    id          SERIAL PRIMARY KEY,
    meeting_id  INT NOT NULL REFERENCES public_meetings(id) ON DELETE CASCADE,
    post_id     INT REFERENCES detected_public_posts(id) ON DELETE SET NULL,
    platform    VARCHAR(40),
    url         TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Algorithmic (non-LLM) hashtag suggestions, kept separate from live trends.
CREATE TABLE IF NOT EXISTS ai_generated_hashtags (
    id          SERIAL PRIMARY KEY,
    topic       VARCHAR(255) NOT NULL,
    category_id INT REFERENCES issue_categories(id) ON DELETE SET NULL,
    language    VARCHAR(10) NOT NULL DEFAULT 'en',
    suggestions JSONB NOT NULL DEFAULT '[]',
    created_by  INT REFERENCES admins(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed multilingual matching terms per category (used to classify collected posts).
INSERT INTO issue_keywords (category_id, keyword, language)
SELECT c.id, t.keyword, t.language FROM issue_categories c
JOIN (VALUES
    ('population','population','en'),('population','migration','en'),('population','மக்கள்தொகை','ta'),('population','ජනගහනය','si'),
    ('poverty','poverty','en'),('poverty','cost of living','en'),('poverty','வறுமை','ta'),('poverty','දරිද්‍රතාවය','si'),
    ('welfare','welfare','en'),('welfare','social security','en'),('welfare','சமூக நலன்','ta'),('welfare','සුබසාධනය','si'),
    ('housing','housing','en'),('housing','electricity bill','en'),('housing','வீட்டுவசதி','ta'),('housing','නිවාස','si'),
    ('education','education','en'),('education','school','en'),('education','university','en'),('education','கல்வி','ta'),('education','අධ්‍යාපනය','si'),
    ('health','health','en'),('health','hospital','en'),('health','medicine','en'),('health','சுகாதாரம்','ta'),('health','සෞඛ්‍යය','si'),
    ('economy','economy','en'),('economy','inflation','en'),('economy','tax','en'),('economy','jobs','en'),('economy','பொருளாதாரம்','ta'),('economy','ආර්ථිකය','si'),
    ('agriculture','agriculture','en'),('agriculture','fertilizer','en'),('agriculture','fisheries','en'),('agriculture','விவசாயம்','ta'),('agriculture','කෘෂිකර්මය','si'),
    ('water','water','en'),('water','irrigation','en'),('water','drinking water','en'),('water','நீர்வளம்','ta'),('water','ජල සම්පත්','si'),
    ('land-environment','environment','en'),('land-environment','flood','en'),('land-environment','land','en'),('land-environment','சுற்றுச்சூழல்','ta'),('land-environment','පරිසරය','si'),
    ('infrastructure','infrastructure','en'),('infrastructure','road','en'),('infrastructure','internet','en'),('infrastructure','transport','en'),('infrastructure','உட்கட்டமைப்பு','ta'),('infrastructure','යටිතල පහසුකම්','si'),
    ('governance','governance','en'),('governance','election','en'),('governance','corruption','en'),('governance','தேர்தல்','ta'),('governance','මැතිවරණය','si')
) AS t(slug, keyword, language) ON c.slug = t.slug
ON CONFLICT (category_id, keyword) DO NOTHING;

COMMIT;