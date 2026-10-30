-- V47: cashless wallets and wristbands, opt-in dynamic pricing, ticket insurance add-on.
-- (V46 is reserved for the live analytics PR.)

-- Cashless: one wallet per ticket holder per event. Amounts in cents to avoid rounding.
CREATE TABLE IF NOT EXISTS cashless_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticket_id UUID REFERENCES tickets(id) ON DELETE SET NULL,
  balance_cents BIGINT NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'frozen', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

-- Wristband / NFC tag linked to a ticket. Only a SHA-256 hash of the tag UID is stored.
CREATE TABLE IF NOT EXISTS wristbands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES cashless_wallets(id) ON DELETE CASCADE,
  tag_hash VARCHAR(64) NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ledger: every top-up, charge and refund. client_ref makes offline POS retries idempotent.
CREATE TABLE IF NOT EXISTS cashless_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES cashless_wallets(id) ON DELETE CASCADE,
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('topup', 'charge', 'refund')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  vendor_id UUID,
  staff_id UUID,
  client_ref VARCHAR(64),
  offline BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cashless_client_ref ON cashless_ledger (wallet_id, client_ref) WHERE client_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cashless_ledger_wallet ON cashless_ledger (wallet_id, created_at);

-- Dynamic pricing: organiser opt-in per ticket type, with a floor and ceiling.
ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS dynamic_pricing BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS price_min DECIMAL(10,2);
ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS price_max DECIMAL(10,2);
ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS price_base DECIMAL(10,2); -- the organiser's set price; ticket_types.price is what buyers pay now
ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS price_updated_at TIMESTAMPTZ;
-- order_items.unit_price is captured when the hold is made, so a price move never changes a checkout already under way.

-- Ticket insurance: an opt-in add-on per order, and claims that become refunds.
CREATE TABLE IF NOT EXISTS insurance_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  provider VARCHAR(30) NOT NULL,
  provider_ref VARCHAR(120),
  premium DECIMAL(10,2) NOT NULL,
  cover DECIMAL(10,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'quoted' CHECK (status IN ('quoted', 'active', 'claimed', 'void')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS insurance_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id UUID NOT NULL REFERENCES insurance_policies(id) ON DELETE CASCADE,
  reason VARCHAR(30) NOT NULL,
  detail TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'declined')),
  refund_id UUID REFERENCES refunds(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
