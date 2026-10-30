-- Same-day payouts: each organiser picks a schedule (weekly is the old behaviour) and a reserve kept back for refunds.
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS payout_schedule VARCHAR(10) NOT NULL DEFAULT 'weekly';
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS payout_reserve_pct DECIMAL(5,2) NOT NULL DEFAULT 10.00;

-- Every movement of organiser money, newest last. Amounts are signed: + owed to the organiser, - paid out or fees.
CREATE TABLE IF NOT EXISTS payout_ledger (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID NOT NULL REFERENCES organizers(id),
  entry_type VARCHAR(20) NOT NULL,      -- request | instant_fee | transfer | reversal
  amount DECIMAL(12,2) NOT NULL,
  reference VARCHAR(80),
  request_id UUID,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payout_ledger_org ON payout_ledger(organizer_id, created_at);

CREATE TABLE IF NOT EXISTS payout_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID NOT NULL REFERENCES organizers(id),
  speed VARCHAR(10) NOT NULL,            -- daily | instant
  gross DECIMAL(12,2) NOT NULL,
  fee DECIMAL(12,2) NOT NULL DEFAULT 0,
  net DECIMAL(12,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'requested', -- requested | submitted | paid | failed
  provider VARCHAR(30) NOT NULL DEFAULT 'manual_export',
  provider_reference VARCHAR(80),
  idempotency_key VARCHAR(80) UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_payout_requests_org ON payout_requests(organizer_id, created_at);
ALTER TABLE payouts ADD COLUMN IF NOT EXISTS request_id UUID REFERENCES payout_requests(id);
