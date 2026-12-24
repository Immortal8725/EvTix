-- Phase 2: Organiser Tiers 1-3 (subscriptions & emblems) and Event Partner Shops

CREATE TABLE organizer_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  tier VARCHAR(16) NOT NULL DEFAULT 'FREE' CHECK (tier IN ('FREE', 'TIER_1', 'TIER_2', 'TIER_3')),
  status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAST_DUE', 'CANCELED', 'TRIAL')),
  monthly_price_cents INT NOT NULL DEFAULT 0 CHECK (monthly_price_cents >= 0),
  paystack_plan_code VARCHAR(80),
  paystack_subscription_code VARCHAR(80),
  paystack_customer_code VARCHAR(80),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_organizer_subscriptions_tier_status ON organizer_subscriptions (tier, status);

CREATE TABLE event_partner_shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, shop_id)
);

CREATE INDEX idx_event_partner_shops_event ON event_partner_shops (event_id);
CREATE INDEX idx_event_partner_shops_shop ON event_partner_shops (shop_id);
