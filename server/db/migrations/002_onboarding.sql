-- Onboarding flag for first-time character setup.
ALTER TABLE players ADD COLUMN IF NOT EXISTS onboarded BOOLEAN NOT NULL DEFAULT FALSE;
