-- Lifetime funny/wild counters (Thiago, 2026-12-20). One JSONB blob so
-- adding a counter never needs a migration; every increment happens on
-- an event that already fires server-side (no per-tick tracking).
ALTER TABLE players ADD COLUMN IF NOT EXISTS stats JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Backfill missions failed from analytics events (already recorded).
UPDATE players p
SET stats = p.stats || jsonb_build_object('missionsFailed', counts.n)
FROM (
  SELECT player_id, COUNT(*)::int AS n
  FROM analytics_events
  WHERE event_name = 'mission_failed' AND player_id IS NOT NULL
  GROUP BY player_id
) counts
WHERE counts.player_id = p.id
  AND NOT (p.stats ? 'missionsFailed');
