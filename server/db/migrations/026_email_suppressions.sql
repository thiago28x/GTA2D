-- Email suppression list (migration 026; kept in schema.sql for fresh installs).
-- Do-not-email list for marketing/retention mail: unsubscribes, permanent
-- bounces, complaints, manual blocks. Transactional mail ignores this table.
-- Idempotent: the store re-runs schema + migrations on every boot.
CREATE TABLE IF NOT EXISTS email_suppressions (
  email TEXT PRIMARY KEY,
  reason TEXT NOT NULL CHECK (reason IN ('unsubscribe', 'bounce', 'complaint', 'manual')),
  source TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
