-- Crime points scaled to 10% (Thiago, 2026-12-20): totals were reaching
-- millions. Curve base in shared/crime-levels.js scaled 150 -> 15 with
-- this, so levels/titles are preserved while numbers shrink 10x.
UPDATE players SET crime_points = crime_points / 10 WHERE crime_points > 0;
