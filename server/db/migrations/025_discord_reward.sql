-- One-time HEAT reward for joining the Turbo Vice Discord server.
-- One row per game account and per Discord account, so the reward can
-- never be farmed by leaving/rejoining or linking alt accounts.
CREATE TABLE IF NOT EXISTS discord_links (
  player_id TEXT PRIMARY KEY REFERENCES players(id),
  discord_user_id TEXT NOT NULL UNIQUE,
  heat_awarded INTEGER NOT NULL CHECK (heat_awarded > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
