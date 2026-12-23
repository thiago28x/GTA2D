-- Idempotent: PostgresStore replays schema and all migrations on every boot.
CREATE TABLE IF NOT EXISTS waifu_accounts (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  consent_at TIMESTAMPTZ,
  locale TEXT NOT NULL DEFAULT 'en',
  proactive BOOLEAN NOT NULL DEFAULT FALSE,
  muted_alerts BOOLEAN NOT NULL DEFAULT FALSE,
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  active_until TIMESTAMPTZ,
  next_checkin TIMESTAMPTZ,
  trial_used INTEGER NOT NULL DEFAULT 0 CHECK (trial_used BETWEEN 0 AND 10),
  stripe_customer TEXT UNIQUE,
  stripe_subscription TEXT UNIQUE,
  billing_status TEXT,
  paid_until TIMESTAMPTZ,
  billing_checked_at TIMESTAMPTZ,
  checkout_id TEXT
);
CREATE INDEX IF NOT EXISTS waifu_due_checkins ON waifu_accounts(next_checkin) WHERE proactive;
CREATE TABLE IF NOT EXISTS waifu_threads (
  player_id TEXT NOT NULL REFERENCES waifu_accounts(player_id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL,
  muted BOOLEAN NOT NULL DEFAULT FALSE,
  last_read BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY(player_id, npc_id)
);
CREATE TABLE IF NOT EXISTS waifu_messages (
  id BIGSERIAL PRIMARY KEY,
  player_id TEXT NOT NULL,
  npc_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('player', 'reply', 'checkin')),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY(player_id, npc_id) REFERENCES waifu_threads(player_id, npc_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS waifu_thread_history ON waifu_messages(player_id,npc_id,id DESC);
CREATE TABLE IF NOT EXISTS waifu_requests (
  player_id TEXT NOT NULL REFERENCES waifu_accounts(player_id) ON DELETE CASCADE,
  id UUID NOT NULL,
  npc_id TEXT NOT NULL,
  trial BOOLEAN NOT NULL,
  proactive BOOLEAN NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','done','failed')),
  reply_id BIGINT,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '35 seconds',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(player_id,id)
);
CREATE INDEX IF NOT EXISTS waifu_requests_rate ON waifu_requests(player_id,created_at DESC);
CREATE TABLE IF NOT EXISTS waifu_spend_days (
  day DATE PRIMARY KEY,
  reserved_micros BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS waifu_billing_events (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS waifu_push_devices (
  endpoint TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES waifu_accounts(player_id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS waifu_push_owner ON waifu_push_devices(player_id);
