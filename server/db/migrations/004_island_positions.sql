ALTER TABLE players ADD COLUMN IF NOT EXISTS island_positions JSONB NOT NULL DEFAULT '{}'::jsonb;
