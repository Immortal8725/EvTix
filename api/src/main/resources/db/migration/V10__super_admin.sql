-- Super admin split. Existing admins keep the 'admin' role; nobody is promoted automatically.
-- Promote the first production super admin explicitly:
--   UPDATE users SET role = 'super_admin' WHERE phone = '<phone>';

CREATE TABLE platform_settings (
  key VARCHAR(60) PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO platform_settings (key, value) VALUES
  ('fee_percentage', '0.03'),
  ('fee_fixed', '3.50'),
  ('admin_refund_limit', '1000.00'),
  ('payout_rolling_hours', '24'),
  ('payment_providers', 'peach,paystack,mpesa'),
  ('countries', 'ZA,NG,KE'),
  ('cities', 'Johannesburg,Cape Town,Durban,Pretoria,Gqeberha,Bloemfontein,Lagos,Nairobi')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE admin_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  kind VARCHAR(20) NOT NULL DEFAULT 'report',
  subject_type VARCHAR(30) NOT NULL,
  subject_id UUID,
  order_id UUID REFERENCES orders(id),
  reporter_id UUID REFERENCES users(id),
  reason TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  resolution TEXT,
  resolved_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX idx_admin_reports_status ON admin_reports(status, created_at DESC);

ALTER TABLE organizers ADD COLUMN suspension_reason TEXT;
ALTER TABLE events ADD COLUMN takedown_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_audit_trail_created ON audit_trail(created_at DESC);
