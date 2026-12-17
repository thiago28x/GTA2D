-- Vehicle ownership & shared garages (v1)
-- Extends the canonical owned_vehicles table from schema.sql / 003_garages_and_regions.sql.

ALTER TABLE owned_vehicles ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'car';
ALTER TABLE owned_vehicles ADD COLUMN IF NOT EXISTS garage_id TEXT;
ALTER TABLE owned_vehicles ADD COLUMN IF NOT EXISTS active_session_id TEXT;
ALTER TABLE owned_vehicles ADD COLUMN IF NOT EXISTS active_room_id TEXT;
ALTER TABLE owned_vehicles ADD COLUMN IF NOT EXISTS active_server_id TEXT;

-- Strip any legacy credential-like active_session_id values without reading or logging them.
UPDATE owned_vehicles
SET active_session_id = NULL,
    active_room_id = NULL,
    active_server_id = NULL,
    status = CASE WHEN status = 'active' THEN 'stored' ELSE status END,
    updated_at = NOW()
WHERE active_session_id IS NOT NULL
  AND active_session_id NOT LIKE 'conn_%';

CREATE INDEX IF NOT EXISTS owned_vehicles_owner_garage_idx
  ON owned_vehicles (owner_player_id, garage_id, status);

CREATE INDEX IF NOT EXISTS owned_vehicles_active_server_idx
  ON owned_vehicles (active_server_id)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS player_garages (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  garage_id TEXT NOT NULL,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, garage_id)
);

CREATE TABLE IF NOT EXISTS vehicle_tx_idempotency (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  operation TEXT NOT NULL,
  client_key TEXT NOT NULL,
  request_fingerprint TEXT NOT NULL,
  response_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, operation, client_key)
);

CREATE TABLE IF NOT EXISTS server_instances (
  server_id TEXT PRIMARY KEY,
  last_heartbeat TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
