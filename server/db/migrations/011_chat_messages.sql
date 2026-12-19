-- Global chat (migration 011): one shared channel for all rooms/islands,
-- persisted so history survives reconnects, island travel and restarts.
-- Idempotent: the store re-runs schema + migrations on every boot.
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id TEXT,
  username TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS chat_messages_created_idx
  ON chat_messages (created_at DESC);
