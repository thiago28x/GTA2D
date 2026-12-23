-- One permanent purchase per player/SKU. An edition's distinct model ID,
-- owner and actual grant are bound to its HEAT receipt for as long as it exists.
CREATE UNIQUE INDEX IF NOT EXISTS owned_vehicles_receipt_identity
  ON owned_vehicles(id, owner_player_id, vehicle_model);
CREATE UNIQUE INDEX IF NOT EXISTS owned_vehicles_seasonal_once
  ON owned_vehicles(owner_player_id, vehicle_model) WHERE acquisition_type='seasonal';

CREATE TABLE IF NOT EXISTS seasonal_car_receipts (
  id UUID PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
  sku TEXT NOT NULL,
  edition TEXT NOT NULL,
  request_key TEXT NOT NULL,
  quote_version TEXT NOT NULL,
  heat_paid INTEGER NOT NULL CHECK (heat_paid > 0),
  vehicle_id UUID NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(player_id,sku),
  UNIQUE(player_id,request_key),
  FOREIGN KEY(vehicle_id,player_id,sku)
    REFERENCES owned_vehicles(id,owner_player_id,vehicle_model) ON DELETE RESTRICT
);
-- Bind a second tab's distinct key to the same permanent successful result.
-- Reusing any successful request key for another item is a conflict.
CREATE TABLE IF NOT EXISTS seasonal_car_request_keys (
  player_id TEXT NOT NULL,
  request_key TEXT NOT NULL,
  sku TEXT NOT NULL,
  quote_version TEXT NOT NULL,
  PRIMARY KEY(player_id,request_key),
  FOREIGN KEY(player_id,sku) REFERENCES seasonal_car_receipts(player_id,sku) ON DELETE RESTRICT
);
INSERT INTO seasonal_car_request_keys(player_id,request_key,sku,quote_version)
  SELECT player_id,request_key,sku,quote_version FROM seasonal_car_receipts
  ON CONFLICT DO NOTHING;
CREATE INDEX IF NOT EXISTS seasonal_car_receipts_edition_idx
  ON seasonal_car_receipts(edition,sku);

-- Unassigned vehicles are paid reservations awaiting storage, never live cars.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='owned_vehicles'::regclass AND conname='seasonal_car_pending_delivery') THEN
    ALTER TABLE owned_vehicles ADD CONSTRAINT seasonal_car_pending_delivery
      CHECK (acquisition_type <> 'seasonal' OR garage_id IS NOT NULL OR status = 'stored');
  END IF;
END $$;
