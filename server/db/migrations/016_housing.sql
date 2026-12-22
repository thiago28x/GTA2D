-- Additive and safe to re-run at startup. Legacy/preparatory property rows are
-- not converted to deeds without an authoritative address and acquisition record.
ALTER TABLE owned_properties ADD COLUMN IF NOT EXISTS housing_source TEXT CHECK (housing_source IN ('purchase','story'));
ALTER TABLE owned_properties ADD COLUMN IF NOT EXISTS housing_garage_id TEXT;
ALTER TABLE owned_properties ADD COLUMN IF NOT EXISTS cash_paid INTEGER NOT NULL DEFAULT 0 CHECK (cash_paid >= 0);
ALTER TABLE owned_properties ADD COLUMN IF NOT EXISTS heat_paid INTEGER NOT NULL DEFAULT 0 CHECK (heat_paid >= 0);
CREATE UNIQUE INDEX IF NOT EXISTS housing_address_owner
  ON owned_properties(owner_player_id,property_definition_id) WHERE housing_source IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS housing_garage_owner
  ON owned_properties(owner_player_id,housing_garage_id) WHERE housing_source IS NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='owned_properties'::regclass AND conname='housing_deed_shape') THEN
    ALTER TABLE owned_properties ADD CONSTRAINT housing_deed_shape CHECK (
      housing_source IS NULL OR (
        housing_garage_id IS NOT NULL AND housing_garage_id <> '' AND garage_capacity BETWEEN 1 AND 20
        AND property_definition_id = region_id || ':' || housing_garage_id
        AND ((housing_source = 'story' AND cash_paid = 0 AND heat_paid = 0) OR (housing_source = 'purchase' AND cash_paid > 0))
      )
    );
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS housing_purchase_receipts (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  request_key TEXT NOT NULL,
  property_id TEXT NOT NULL,
  quote_version TEXT NOT NULL,
  deed_id UUID NOT NULL REFERENCES owned_properties(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(player_id,request_key)
);
