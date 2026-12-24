-- Cosmetic choice only. The existing account entitlement is the only grant.
-- A revoked grant clears its selections, never the underlying relationship.
CREATE TABLE IF NOT EXISTS companion_wardrobe_preferences (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  contact_id TEXT NOT NULL,
  outfit_id TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  last_request TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(player_id,contact_id),
  FOREIGN KEY(player_id,outfit_id) REFERENCES player_entitlements(player_id,item_id) ON DELETE CASCADE
);
