-- Separate Google-verified administrative sessions from all game accounts.
CREATE TABLE IF NOT EXISTS verified_admin_sessions (
  token_hash TEXT PRIMARY KEY,
  google_email TEXT NOT NULL,
  google_subject TEXT NOT NULL,
  google_audience TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS verified_admin_sessions_expires_idx ON verified_admin_sessions (expires_at);
