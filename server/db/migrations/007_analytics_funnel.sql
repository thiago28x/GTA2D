-- Lean ads/funnel analytics (006 is reserved by feat/lari-npc-registry).
-- Idempotent: the store re-runs schema + migrations on every boot.
-- Attribution is captured on the landing page and sent once at signup;
-- play_sessions + a small server-side event allowlist power the one funnel:
-- signup -> setup -> first play -> first mission -> D1 -> D7.

ALTER TABLE players ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE players ADD COLUMN IF NOT EXISTS signup_method TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS utm_source TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS utm_medium TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS utm_campaign TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS utm_content TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS fbclid TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS referrer_domain TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS device_type TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS country_code TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS setup_completed_at TIMESTAMPTZ;
ALTER TABLE players ADD COLUMN IF NOT EXISTS first_play_at TIMESTAMPTZ;
ALTER TABLE players ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;
ALTER TABLE players ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;
ALTER TABLE players ADD COLUMN IF NOT EXISTS session_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS total_play_seconds BIGINT NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS players_created_utm_idx
  ON players (created_at DESC, utm_campaign, utm_content) WHERE is_test = FALSE;

ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS is_impersonation BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS impersonated_by_player_id TEXT;

CREATE TABLE IF NOT EXISTS play_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  end_reason TEXT,
  start_region_id TEXT,
  end_region_id TEXT,
  is_test BOOLEAN NOT NULL DEFAULT FALSE,
  is_impersonation BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS play_sessions_player_started_idx
  ON play_sessions (player_id, started_at DESC);
CREATE INDEX IF NOT EXISTS play_sessions_started_idx
  ON play_sessions (started_at DESC) WHERE is_test = FALSE AND is_impersonation = FALSE;

CREATE TABLE IF NOT EXISTS analytics_events (
  id BIGSERIAL PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  event_name TEXT NOT NULL CHECK (event_name IN (
    'setup_completed', 'first_play', 'mission_completed', 'mission_failed',
    'island_unlocked', 'vehicle_purchased', 'property_purchased',
    'purchase_completed'
  )),
  properties JSONB NOT NULL DEFAULT '{}'::jsonb,
  region_id TEXT,
  is_test BOOLEAN NOT NULL DEFAULT FALSE,
  is_impersonation BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS analytics_events_name_time_idx
  ON analytics_events (event_name, created_at DESC);
CREATE INDEX IF NOT EXISTS analytics_events_player_time_idx
  ON analytics_events (player_id, created_at DESC);

-- Backfill existing rows (approximate; pre-analytics cohorts are rough).
UPDATE players p SET is_test = TRUE
WHERE p.is_test = FALSE AND (
  p.username LIKE 'Test\_%'
  OR EXISTS (SELECT 1 FROM auth_credentials c
             WHERE c.player_id = p.id AND c.email_normalized LIKE '%@test.local')
);
UPDATE players p SET signup_method = 'test'
WHERE p.signup_method IS NULL AND p.is_test = TRUE;
UPDATE players p SET signup_method = 'google'
WHERE p.signup_method IS NULL
  AND EXISTS (SELECT 1 FROM auth_identities i WHERE i.player_id = p.id AND i.provider = 'google');
UPDATE players p SET signup_method = 'email'
WHERE p.signup_method IS NULL
  AND EXISTS (SELECT 1 FROM auth_credentials c WHERE c.player_id = p.id);
UPDATE players SET setup_completed_at = created_at
WHERE setup_completed_at IS NULL AND onboarded = TRUE;
-- Only recover first play from actual non-impersonated gameplay records.
-- The previous approximation (onboarded = played) ran at every boot and
-- incorrectly counted new players who had only finished character setup.
UPDATE players p SET first_play_at = s.first_play_at
FROM (
  SELECT player_id, MIN(started_at) AS first_play_at FROM play_sessions
  WHERE is_impersonation = FALSE GROUP BY player_id
) s WHERE p.id = s.player_id AND p.first_play_at IS NULL;
UPDATE players SET activated_at = created_at
WHERE activated_at IS NULL AND crime_missions > 0;
UPDATE players SET last_active_at = last_login_at
WHERE last_active_at IS NULL AND last_login_at IS NOT NULL;
