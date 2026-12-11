-- Future-ready columns for multi-island regions and house garages storing owned vehicles.
ALTER TABLE players ADD COLUMN IF NOT EXISTS region_id TEXT NOT NULL DEFAULT 'vice-key-1';
ALTER TABLE owned_properties ADD COLUMN IF NOT EXISTS region_id TEXT NOT NULL DEFAULT 'vice-key-1';
ALTER TABLE owned_properties ADD COLUMN IF NOT EXISTS garage_capacity INTEGER NOT NULL DEFAULT 2 CHECK (garage_capacity >= 0);
ALTER TABLE owned_vehicles ADD COLUMN IF NOT EXISTS garage_property_id UUID REFERENCES owned_properties(id) ON DELETE SET NULL;
ALTER TABLE owned_vehicles ADD COLUMN IF NOT EXISTS color_hex TEXT;
CREATE INDEX IF NOT EXISTS owned_vehicles_garage_idx ON owned_vehicles (garage_property_id) WHERE garage_property_id IS NOT NULL;
