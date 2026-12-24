-- A cold-storage compartment belongs to one real deed, not its public address.
CREATE TABLE IF NOT EXISTS home_fridge_items (
  deed_id UUID NOT NULL REFERENCES owned_properties(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(deed_id,item_id)
);
