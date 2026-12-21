CREATE UNIQUE INDEX IF NOT EXISTS heat_player_account ON economy_accounts(owner_player_id)
  WHERE currency_code='HEAT' AND owner_type='player';

CREATE TABLE IF NOT EXISTS player_entitlements (
  player_id TEXT NOT NULL REFERENCES players(id),
  item_id TEXT NOT NULL,
  source TEXT NOT NULL,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(player_id,item_id)
);

CREATE TABLE IF NOT EXISTS payment_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id TEXT NOT NULL REFERENCES players(id),
  client_key TEXT NOT NULL,
  heat INTEGER NOT NULL CHECK (heat > 0),
  cents INTEGER NOT NULL CHECK (cents > 0),
  currency TEXT NOT NULL DEFAULT 'usd',
  session_id TEXT UNIQUE,
  payment_intent TEXT UNIQUE,
  paid_at TIMESTAMPTZ,
  reversed INTEGER NOT NULL DEFAULT 0 CHECK (reversed BETWEEN 0 AND heat),
  recovered INTEGER NOT NULL DEFAULT 0 CHECK (recovered BETWEEN 0 AND reversed),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(player_id,client_key)
);
CREATE TABLE IF NOT EXISTS heat_payment_events (
  event_id TEXT PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES payment_orders(id),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
