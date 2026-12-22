-- Fixed-window aggregate price monitor. Idempotent: no existing wallet edits.
CREATE INDEX IF NOT EXISTS economy_ledger_time_idx ON economy_ledger(created_at DESC);
