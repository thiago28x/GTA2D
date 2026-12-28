-- Player device config (migration 028; kept in schema.sql for fresh installs).
-- One row per account+device: model/GPU/RAM/screen identity plus the last
-- measured in-session performance, bucketed into a perf tier server-side.
-- Idempotent: the store re-runs schema + migrations on every boot.
CREATE TABLE IF NOT EXISTS player_devices (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  device_key TEXT NOT NULL,
  model TEXT,
  platform TEXT,
  platform_version TEXT,
  browser TEXT,
  device_type TEXT,
  gpu TEXT,
  device_memory_gb REAL,
  cpu_cores INTEGER,
  screen_width INTEGER,
  screen_height INTEGER,
  device_pixel_ratio REAL,
  touch BOOLEAN NOT NULL DEFAULT FALSE,
  perf_tier TEXT NOT NULL DEFAULT 'unknown',
  avg_fps REAL,
  p95_frame_ms REAL,
  quality_tier TEXT,
  pixel_scale INTEGER,
  session_count INTEGER NOT NULL DEFAULT 1,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, device_key)
);
CREATE INDEX IF NOT EXISTS player_devices_tier_idx
  ON player_devices (perf_tier, last_seen_at DESC);
