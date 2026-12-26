-- Service Booking & Quote Requests inside Azantix DMs
CREATE TABLE service_booking_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  item_id UUID NULL REFERENCES shop_items(id) ON DELETE SET NULL,
  requester_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  service_title TEXT NOT NULL,
  requested_date DATE NULL,
  city TEXT NOT NULL DEFAULT '',
  budget_cents BIGINT NULL CHECK (budget_cents IS NULL OR budget_cents >= 0),
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELED')),
  provider_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_booking_requests_requester ON service_booking_requests (requester_user_id, created_at DESC);
CREATE INDEX idx_booking_requests_provider ON service_booking_requests (provider_user_id, created_at DESC);
CREATE INDEX idx_booking_requests_shop ON service_booking_requests (shop_id, created_at DESC);
