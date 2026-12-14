-- One-time cleanup (2026-12-14): the first crime-leveling build seeded
-- banked points from legacy/admin-set players.level on join, so a level-69
-- test account minted 876,575 points and topped the Most Wanted board.
-- Seeding is removed from code; this resets the impossible balances it
-- created (>= 10k points within a day of launch could only be seeded).
-- Counters (kills/jobs/etc.) are real play and stay. Migrations re-run on
-- every boot, so a marker table makes this run exactly once.
DO $$
BEGIN
  IF to_regclass('public.crime_seed_reset_20261214') IS NULL THEN
    UPDATE players SET crime_points = 0, level = 1 WHERE crime_points >= 10000;
    CREATE TABLE crime_seed_reset_20261214 (done_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
  END IF;
END $$;
