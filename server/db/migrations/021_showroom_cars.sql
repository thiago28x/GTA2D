-- Permanent stock showroom HEAT purchases share seasonal_car_receipts and its
-- immutable owner/SKU/model grant constraint. They have their own acquisition
-- source, ledger reason and sale reporting; ordinary cash dealer copies are
-- intentionally unaffected. They can also await a real garage after payment.
CREATE UNIQUE INDEX IF NOT EXISTS owned_vehicles_showroom_once
  ON owned_vehicles(owner_player_id, vehicle_model) WHERE acquisition_type='showroom';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='owned_vehicles'::regclass AND conname='showroom_car_pending_delivery') THEN
    ALTER TABLE owned_vehicles ADD CONSTRAINT showroom_car_pending_delivery
      CHECK (acquisition_type <> 'showroom' OR garage_id IS NOT NULL OR status = 'stored');
  END IF;
END $$;
