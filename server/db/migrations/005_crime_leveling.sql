-- Crime leveling: banked points + lifetime counters on players.
-- Level is derived from crime_points (shared/crime-levels.js);
-- players.level is kept in sync for lobby gating/admin display.
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_points BIGINT NOT NULL DEFAULT 0 CHECK (crime_points >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_kills INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_missions INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_fares INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_arrests INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_escapes INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS crime_cars_stolen INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS players_crime_points_idx ON players (crime_points DESC);
