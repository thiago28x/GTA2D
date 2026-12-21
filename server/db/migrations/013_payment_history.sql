ALTER TABLE payment_orders
  ADD COLUMN IF NOT EXISTS live_mode BOOLEAN,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reversed_cents INTEGER CHECK (reversed_cents BETWEEN 0 AND cents),
  ADD COLUMN IF NOT EXISTS reversal_kind TEXT;
CREATE INDEX IF NOT EXISTS player_payments ON payment_orders(player_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS paid_orders_by_mode ON payment_orders(live_mode, paid_at DESC) WHERE paid_at IS NOT NULL;
