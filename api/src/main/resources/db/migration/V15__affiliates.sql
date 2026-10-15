-- Affiliate programme. The affiliate role is granted by a super admin (users.roles); this table holds the
-- programme settings for that person. Their link code is their existing users.referral_code.
CREATE TABLE affiliates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id),
  status VARCHAR(20) NOT NULL DEFAULT 'active',           -- active | paused
  share_pct DECIMAL(5,2) NOT NULL DEFAULT 30.00,           -- share of the Azantix booking fee, 0-50
  clicks INTEGER NOT NULL DEFAULT 0,
  bank_name VARCHAR(60),
  bank_branch_code VARCHAR(10),
  bank_account_type VARCHAR(20),
  bank_account_holder VARCHAR(120),
  bank_account_last4 VARCHAR(4),
  bank_account_enc TEXT,                                   -- full number, encrypted with the PII cipher
  bank_status VARCHAR(20) NOT NULL DEFAULT 'missing',      -- missing | pending_check | verified | rejected
  bank_status_note TEXT,
  bank_updated_at TIMESTAMPTZ,
  bank_verified_by UUID REFERENCES users(id),
  bank_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Same status words as organiser payouts (#16): requested -> approved -> paid, or held (with a reason) / rejected.
CREATE TABLE affiliate_payouts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  affiliate_id UUID NOT NULL REFERENCES affiliates(id),
  amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'requested',
  hold_reason TEXT,
  bank_reference VARCHAR(80),
  decided_by UUID REFERENCES users(id),
  requested_at TIMESTAMPTZ DEFAULT NOW(),
  decided_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ
);
CREATE INDEX idx_affiliate_payouts_status ON affiliate_payouts(status, requested_at);
CREATE UNIQUE INDEX uq_affiliate_open_payout ON affiliate_payouts(affiliate_id) WHERE status IN ('requested', 'approved', 'held');

-- One commission per paid order. Negative rows (kind = 'clawback') take back commission already paid out
-- when the order is later refunded.
CREATE TABLE affiliate_commissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  affiliate_id UUID NOT NULL REFERENCES affiliates(id),
  order_id UUID NOT NULL REFERENCES orders(id),
  event_id UUID NOT NULL REFERENCES events(id),
  kind VARCHAR(20) NOT NULL DEFAULT 'sale',                -- sale | clawback
  tickets INTEGER NOT NULL DEFAULT 0,
  fee_base DECIMAL(12,2) NOT NULL DEFAULT 0,
  share_pct DECIMAL(5,2) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'earned',            -- earned | reversed
  payout_id UUID REFERENCES affiliate_payouts(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_affiliate_commission_sale ON affiliate_commissions(order_id, kind);
CREATE INDEX idx_affiliate_commissions_aff ON affiliate_commissions(affiliate_id, created_at DESC);
CREATE INDEX idx_affiliate_commissions_payout ON affiliate_commissions(payout_id);
