-- Idempotent: PostgresStore replays schema and all migrations on every boot.
CREATE TABLE IF NOT EXISTS waifu_push_fcm_devices (
  token TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES waifu_accounts(player_id) ON DELETE CASCADE,
  platform TEXT NOT NULL DEFAULT 'android' CHECK (platform IN ('android', 'ios')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS waifu_push_fcm_owner ON waifu_push_fcm_devices(player_id);
