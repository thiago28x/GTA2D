-- New-match-only durable virtual-cash escrow. Never infer historical
-- deposits from ledger rows: an old stake may already have been refunded.
CREATE TABLE IF NOT EXISTS challenge_escrows (
  id TEXT PRIMARY KEY,
  server_id TEXT NOT NULL,
  owner_token TEXT NOT NULL,
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  stake INTEGER NOT NULL CHECK (stake BETWEEN 1 AND 5000),
  from_funded BOOLEAN NOT NULL DEFAULT FALSE,
  to_funded BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ,
  winner_id TEXT,
  outcome TEXT,
  from_payout INTEGER NOT NULL DEFAULT 0 CHECK (from_payout >= 0),
  to_payout INTEGER NOT NULL DEFAULT 0 CHECK (to_payout >= 0),
  CHECK (from_id <> to_id),
  CHECK (winner_id IS NULL OR winner_id IN (from_id, to_id))
);
CREATE INDEX IF NOT EXISTS challenge_escrows_open_server_idx
  ON challenge_escrows (server_id, created_at) WHERE settled_at IS NULL;
CREATE INDEX IF NOT EXISTS challenge_escrows_interrupted_time_idx
  ON challenge_escrows (settled_at DESC) WHERE outcome = 'interrupted';
