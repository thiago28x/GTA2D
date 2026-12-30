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
