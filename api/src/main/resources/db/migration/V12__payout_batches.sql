-- Organiser bank details for payouts. The full account number is stored encrypted (PII cipher); last4 stays for display.
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS bank_account_enc TEXT;
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS bank_account_type VARCHAR(20) DEFAULT 'cheque';
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS bank_status VARCHAR(20) DEFAULT 'missing';
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS bank_status_note TEXT;
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS bank_updated_at TIMESTAMPTZ;
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS bank_verified_at TIMESTAMPTZ;
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS bank_verified_by UUID REFERENCES users(id);

-- Payouts approved by a super admin are grouped into batches. A batch is exported for the bank (manual)
-- or, only when a payout provider is switched on, submitted to that provider.
CREATE TABLE IF NOT EXISTS payout_batches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference VARCHAR(40) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  provider VARCHAR(30) NOT NULL DEFAULT 'manual_export',
  payout_count INTEGER NOT NULL DEFAULT 0,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  exported_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

ALTER TABLE payouts ADD COLUMN IF NOT EXISTS batch_id UUID REFERENCES payout_batches(id);
ALTER TABLE payouts ADD COLUMN IF NOT EXISTS hold_reason TEXT;
ALTER TABLE payouts ADD COLUMN IF NOT EXISTS bank_reference VARCHAR(80);
CREATE INDEX IF NOT EXISTS idx_payouts_batch ON payouts(batch_id);
CREATE INDEX IF NOT EXISTS idx_payouts_status ON payouts(status);

-- Existing organisers captured only last4, so they must re-enter their account before a payout can be batched.
UPDATE organizers SET bank_status = 'missing' WHERE bank_account_enc IS NULL;
