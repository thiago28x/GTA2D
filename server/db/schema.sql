-- Fresh-install reference schema for the server foundation.
-- Production changes should be applied through ordered migrations under server/db/migrations.
-- Existing server/db/store.js currently expects the legacy players, inventory_items,
-- economy_ledger and mission_progress columns; retain them until repository migration.

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  money BIGINT NOT NULL DEFAULT 500 CHECK (money >= 0),
  vehicle_model TEXT NOT NULL DEFAULT 'redHatchback',
  pos_x DOUBLE PRECISION NOT NULL DEFAULT -6,
  pos_z DOUBLE PRECISION NOT NULL DEFAULT 2.2,
  heading DOUBLE PRECISION NOT NULL DEFAULT 1.57079632679,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS players_username_idx ON players (LOWER(username));

-- Password/email credentials are deliberately separate from public player profiles.
CREATE TABLE IF NOT EXISTS auth_credentials (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  email_normalized TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_hash_scheme TEXT NOT NULL DEFAULT 'argon2id',
  password_changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  email_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS auth_identities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  provider_subject TEXT NOT NULL,
  provider_email TEXT,
  provider_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, provider_subject)
);
CREATE INDEX IF NOT EXISTS auth_identities_player_idx ON auth_identities (player_id);
CREATE TABLE IF NOT EXISTS auth_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  family_id UUID NOT NULL DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  replaced_by UUID REFERENCES auth_sessions(id),
  device_label TEXT,
  created_ip INET,
  user_agent TEXT,
  CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS auth_sessions_player_active_idx ON auth_sessions (player_id, expires_at) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS auth_sessions_family_idx ON auth_sessions (family_id);
CREATE TABLE IF NOT EXISTS auth_action_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  token_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS auth_action_tokens_player_idx ON auth_action_tokens (player_id, purpose, expires_at);
CREATE TABLE IF NOT EXISTS player_security_events (
  id BIGSERIAL PRIMARY KEY,
  player_id TEXT REFERENCES players(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip INET,
  user_agent TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS player_security_events_player_time_idx ON player_security_events (player_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS player_profiles (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  display_name TEXT,
  bio TEXT NOT NULL DEFAULT '' CHECK (char_length(bio) <= 280),
  avatar_id TEXT,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'friends', 'private')),
  profile_version INTEGER NOT NULL DEFAULT 1 CHECK (profile_version > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS player_settings (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  settings_version INTEGER NOT NULL DEFAULT 1 CHECK (settings_version > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS player_state (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  safe_x DOUBLE PRECISION NOT NULL DEFAULT -6,
  safe_z DOUBLE PRECISION NOT NULL DEFAULT 2.2,
  heading DOUBLE PRECISION NOT NULL DEFAULT 1.57079632679,
  selected_vehicle_model TEXT NOT NULL DEFAULT 'redHatchback',
  state_version INTEGER NOT NULL DEFAULT 1 CHECK (state_version > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_items (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, item_id)
);
CREATE TABLE IF NOT EXISTS item_instances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_player_id TEXT NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
  item_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'owned' CHECK (status IN ('owned', 'equipped', 'escrow', 'consumed')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS item_instances_owner_idx ON item_instances (owner_player_id, status);
CREATE TABLE IF NOT EXISTS mission_progress (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  mission_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_started',
  progress JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, mission_id)
);
CREATE INDEX IF NOT EXISTS mission_progress_status_idx ON mission_progress (player_id, status);
CREATE TABLE IF NOT EXISTS npc_relationships (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL,
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, npc_id)
);
CREATE TABLE IF NOT EXISTS player_flags (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  flag_key TEXT NOT NULL,
  value JSONB NOT NULL DEFAULT 'true'::jsonb,
  source_event_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, flag_key)
);

-- Legacy single-delta ledger is retained for current store.js compatibility.
CREATE TABLE IF NOT EXISTS economy_ledger (
  id BIGSERIAL PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL UNIQUE,
  delta_money BIGINT NOT NULL DEFAULT 0,
  item_id TEXT,
  delta_qty INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT 'tx',
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS economy_ledger_player_time_idx ON economy_ledger (player_id, created_at DESC);

-- Canonical double-entry model for future economy service. Balances are integer credits.
CREATE TABLE IF NOT EXISTS economy_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type TEXT NOT NULL CHECK (owner_type IN ('player', 'system')),
  owner_player_id TEXT REFERENCES players(id) ON DELETE RESTRICT,
  account_key TEXT NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'CREDITS',
  balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((owner_type = 'player' AND owner_player_id IS NOT NULL) OR (owner_type = 'system' AND owner_player_id IS NULL)),
  UNIQUE (owner_player_id, account_key, currency_code)
);
CREATE UNIQUE INDEX IF NOT EXISTS economy_system_account_unique_idx ON economy_accounts (account_key, currency_code) WHERE owner_type = 'system';
CREATE INDEX IF NOT EXISTS economy_accounts_player_idx ON economy_accounts (owner_player_id, currency_code) WHERE owner_type = 'player';
CREATE TABLE IF NOT EXISTS economy_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  actor_player_id TEXT REFERENCES players(id) ON DELETE SET NULL,
  transaction_type TEXT NOT NULL,
  source_event_id TEXT,
  room_id TEXT,
  reason TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS economy_transactions_actor_time_idx ON economy_transactions (actor_player_id, created_at DESC);
CREATE INDEX IF NOT EXISTS economy_transactions_source_idx ON economy_transactions (source_event_id) WHERE source_event_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS economy_entries (
  id BIGSERIAL PRIMARY KEY,
  transaction_id UUID NOT NULL REFERENCES economy_transactions(id) ON DELETE RESTRICT,
  account_id UUID NOT NULL REFERENCES economy_accounts(id) ON DELETE RESTRICT,
  amount BIGINT NOT NULL CHECK (amount <> 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS economy_entries_transaction_idx ON economy_entries (transaction_id);
CREATE INDEX IF NOT EXISTS economy_entries_account_time_idx ON economy_entries (account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS owned_vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_player_id TEXT NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
  vehicle_model TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'stored' CHECK (status IN ('stored', 'active', 'escrow', 'impounded')),
  condition JSONB NOT NULL DEFAULT '{}'::jsonb,
  customization JSONB NOT NULL DEFAULT '{}'::jsonb,
  acquisition_type TEXT NOT NULL DEFAULT 'starter',
  acquisition_reference TEXT,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS owned_vehicles_owner_status_idx ON owned_vehicles (owner_player_id, status);
CREATE TABLE IF NOT EXISTS owned_properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_player_id TEXT NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
  property_definition_id TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS owned_properties_owner_idx ON owned_properties (owner_player_id);

CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
  id BIGSERIAL PRIMARY KEY,
  board_key TEXT NOT NULL,
  period_key TEXT NOT NULL,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  score BIGINT NOT NULL,
  rank INTEGER NOT NULL CHECK (rank > 0),
  public_display_name TEXT NOT NULL,
  definition_version INTEGER NOT NULL DEFAULT 1,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (board_key, period_key, player_id),
  UNIQUE (board_key, period_key, rank)
);
CREATE INDEX IF NOT EXISTS leaderboard_page_idx ON leaderboard_snapshots (board_key, period_key, rank);
CREATE TABLE IF NOT EXISTS outbox_events (
  id BIGSERIAL PRIMARY KEY,
  event_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT
);
CREATE INDEX IF NOT EXISTS outbox_pending_idx ON outbox_events (available_at, id) WHERE processed_at IS NULL;

-- Accounts MVP: public profile + moderation fields on players (idempotent, forward-only).
ALTER TABLE players ADD COLUMN IF NOT EXISTS level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1);
ALTER TABLE players ADD COLUMN IF NOT EXISTS avatar TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS player_mesh TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'player';
ALTER TABLE players ADD COLUMN IF NOT EXISTS banned BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE players ADD COLUMN IF NOT EXISTS ban_reason TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ;
ALTER TABLE players ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS players_username_uniq ON players (LOWER(username));
EXCEPTION WHEN unique_violation THEN
  RAISE NOTICE 'legacy duplicate usernames present; players_username_uniq not created';
END $$;

-- Onboarding flag for first-time character setup.
ALTER TABLE players ADD COLUMN IF NOT EXISTS onboarded BOOLEAN NOT NULL DEFAULT FALSE;

-- Future-ready columns for multi-island regions and house garages storing owned vehicles.
ALTER TABLE players ADD COLUMN IF NOT EXISTS region_id TEXT NOT NULL DEFAULT 'vice-key-1';
ALTER TABLE owned_properties ADD COLUMN IF NOT EXISTS region_id TEXT NOT NULL DEFAULT 'vice-key-1';
ALTER TABLE owned_properties ADD COLUMN IF NOT EXISTS garage_capacity INTEGER NOT NULL DEFAULT 2 CHECK (garage_capacity >= 0);
ALTER TABLE owned_vehicles ADD COLUMN IF NOT EXISTS garage_property_id UUID REFERENCES owned_properties(id) ON DELETE SET NULL;
ALTER TABLE owned_vehicles ADD COLUMN IF NOT EXISTS color_hex TEXT;
CREATE INDEX IF NOT EXISTS owned_vehicles_garage_idx ON owned_vehicles (garage_property_id) WHERE garage_property_id IS NOT NULL;

-- Crime leveling: banked points are the source of truth (level is derived
-- in shared/crime-levels.js; players.level is kept in sync for lobby/admin).
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_points BIGINT NOT NULL DEFAULT 0 CHECK (crime_points >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_kills INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_missions INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_fares INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_arrests INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_escapes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_cars_stolen INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS players_crime_points_idx ON players (crime_points DESC);

-- Lean ads/funnel analytics (migration 007; kept here for fresh installs).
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
CREATE TABLE IF NOT EXISTS player_devices (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  device_key TEXT NOT NULL,
  model TEXT,
  platform TEXT,
  platform_version TEXT,
  browser TEXT,
  device_type TEXT,
  gpu TEXT,
  device_memory_gb REAL,
  cpu_cores INTEGER,
  screen_width INTEGER,
  screen_height INTEGER,
  device_pixel_ratio REAL,
  touch BOOLEAN NOT NULL DEFAULT FALSE,
  perf_tier TEXT NOT NULL DEFAULT 'unknown',
  avg_fps REAL,
  p95_frame_ms REAL,
  quality_tier TEXT,
  pixel_scale INTEGER,
  session_count INTEGER NOT NULL DEFAULT 1,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, device_key)
);
CREATE INDEX IF NOT EXISTS player_devices_tier_idx
  ON player_devices (perf_tier, last_seen_at DESC);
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

-- Feature requests (migration 009; kept here for fresh installs).
-- Modeled on Waifu Dungeon's feature tree: bug/feature/QoL requests with
-- upvotes, comments, comment upvotes, and an admin-driven status.
CREATE TABLE IF NOT EXISTS feature_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL CHECK (category IN ('bug', 'feature', 'QoL')),
  status TEXT NOT NULL DEFAULT 'Request' CHECK (status IN (
    'Request', 'Rejected', 'Working on it', 'Added partially', 'Finished'
  )),
  title TEXT NOT NULL,
  text_content TEXT NOT NULL,
  created_by TEXT REFERENCES players(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS feature_requests_created_idx
  ON feature_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS feature_requests_category_status_idx
  ON feature_requests (category, status);
CREATE TABLE IF NOT EXISTS feature_request_upvotes (
  feature_id UUID NOT NULL REFERENCES feature_requests(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (feature_id, player_id)
);
CREATE TABLE IF NOT EXISTS feature_request_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feature_id UUID NOT NULL REFERENCES feature_requests(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES players(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS feature_request_comments_feature_idx
  ON feature_request_comments (feature_id, created_at ASC);
CREATE TABLE IF NOT EXISTS feature_request_comment_upvotes (
  comment_id UUID NOT NULL REFERENCES feature_request_comments(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (comment_id, player_id)
);

-- Global chat (migration 011; kept here for fresh installs).
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id TEXT,
  username TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS chat_messages_created_idx
  ON chat_messages (created_at DESC);

-- Chat safety (migration 029).
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS audience JSONB;
CREATE TABLE IF NOT EXISTS chat_friends_only (player_id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS chat_blocks (
  owner_id TEXT NOT NULL, target_id TEXT NOT NULL, username TEXT NOT NULL,
  PRIMARY KEY(owner_id,target_id)
);
CREATE INDEX IF NOT EXISTS chat_blocks_target ON chat_blocks(target_id);
CREATE TABLE IF NOT EXISTS chat_reports (
  message_id UUID REFERENCES chat_messages(id) ON DELETE CASCADE,
  reporter_id TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(message_id,reporter_id)
);

-- Email suppression list (migration 026; kept here for fresh installs).
CREATE TABLE IF NOT EXISTS email_suppressions (
  email TEXT PRIMARY KEY,
  reason TEXT NOT NULL CHECK (reason IN ('unsubscribe', 'bounce', 'complaint', 'manual')),
  source TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
