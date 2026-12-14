-- Per-player NPC relationship state (stage, affection/trust/respect,
-- storyStep, flags, memories, talkCount, lastTalkedAt, lastLine) as JSONB,
-- keyed by registry npc id (data/npcs.json). Shape owned by
-- shared/npc-relationship.js; columns stay minimal like mission_progress.
CREATE TABLE IF NOT EXISTS npc_relationships (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  npc_id TEXT NOT NULL,
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, npc_id)
);
