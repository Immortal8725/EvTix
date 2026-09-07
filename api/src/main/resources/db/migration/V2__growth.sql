ALTER TABLE users ADD COLUMN referral_code VARCHAR(20) UNIQUE;
ALTER TABLE users ADD COLUMN referral_credit DECIMAL(10,2) DEFAULT 0;
ALTER TABLE users ADD COLUMN referred_by UUID REFERENCES users(id);

CREATE TABLE promo_codes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID REFERENCES organizers(id) NOT NULL,
  event_id UUID REFERENCES events(id),
  code VARCHAR(32) NOT NULL,
  discount_type VARCHAR(20) NOT NULL,
  value DECIMAL(10,2) NOT NULL,
  max_redemptions INTEGER,
  redemption_count INTEGER DEFAULT 0,
  min_subtotal DECIMAL(10,2) DEFAULT 0,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_promo_code_upper ON promo_codes (upper(code));
CREATE INDEX idx_promo_event ON promo_codes(event_id);

CREATE TABLE promo_redemptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  promo_id UUID REFERENCES promo_codes(id) NOT NULL,
  user_id UUID REFERENCES users(id) NOT NULL,
  order_id UUID REFERENCES orders(id),
  amount DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE orders ADD COLUMN discount_amount DECIMAL(10,2) DEFAULT 0;
ALTER TABLE orders ADD COLUMN promo_code_id UUID REFERENCES promo_codes(id);
ALTER TABLE orders ADD COLUMN referral_code VARCHAR(20);
ALTER TABLE orders ADD COLUMN credit_applied DECIMAL(10,2) DEFAULT 0;

ALTER TABLE tickets ADD COLUMN transferred_from UUID REFERENCES tickets(id);

CREATE TABLE referrals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  referrer_id UUID REFERENCES users(id) NOT NULL,
  referee_id UUID REFERENCES users(id) NOT NULL,
  order_id UUID REFERENCES orders(id),
  credit_amount DECIMAL(10,2) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_referrals_referrer ON referrals(referrer_id);

CREATE TABLE resale_listings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id UUID REFERENCES tickets(id) UNIQUE NOT NULL,
  seller_id UUID REFERENCES users(id) NOT NULL,
  event_id UUID REFERENCES events(id) NOT NULL,
  ticket_type_id UUID REFERENCES ticket_types(id),
  face_value DECIMAL(10,2) NOT NULL,
  asking_price DECIMAL(10,2) NOT NULL,
  status VARCHAR(20) DEFAULT 'listed',
  buyer_id UUID REFERENCES users(id),
  new_ticket_id UUID REFERENCES tickets(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  sold_at TIMESTAMPTZ
);

CREATE INDEX idx_resale_status ON resale_listings(status, created_at DESC);
CREATE INDEX idx_resale_event ON resale_listings(event_id, status);
