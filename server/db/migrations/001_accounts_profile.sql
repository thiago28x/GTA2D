-- Accounts MVP: public profile + moderation fields on players (idempotent, forward-only).
ALTER TABLE players ADD COLUMN IF NOT EXISTS level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1);
ALTER TABLE players ADD COLUMN IF NOT EXISTS avatar TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS player_mesh TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'player';
ALTER TABLE players ADD COLUMN IF NOT EXISTS banned BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE players ADD COLUMN IF NOT EXISTS ban_reason TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ;
ALTER TABLE players ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
DO $$ BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS players_username_uniq ON players (LOWER(username));
EXCEPTION WHEN unique_violation THEN
  RAISE NOTICE 'legacy duplicate usernames present; players_username_uniq not created';
END $$;
