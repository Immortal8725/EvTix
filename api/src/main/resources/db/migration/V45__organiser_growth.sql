-- Organiser growth: where sales came from (UTM), opt-in campaigns, and paid Featured spots.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS utm_source VARCHAR(60);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS utm_medium VARCHAR(60);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS utm_campaign VARCHAR(80);
CREATE INDEX IF NOT EXISTS idx_orders_event_paid ON orders (event_id, payment_completed_at) WHERE status = 'paid';

-- POPIA s69: campaigns only go to people with a granted marketing_consents row for this organiser and channel.
CREATE TABLE IF NOT EXISTS campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id UUID NOT NULL REFERENCES organizers(id) ON DELETE CASCADE,
  event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  channel VARCHAR(20) NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp')),
  subject VARCHAR(120),
  body TEXT NOT NULL,
  audience INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_campaigns_org ON campaigns (organizer_id, created_at DESC);

-- Paid "Featured" spots: the organiser asks, pays, and an admin switches it on (events.featured from V29).
CREATE TABLE IF NOT EXISTS featured_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  organizer_id UUID NOT NULL REFERENCES organizers(id) ON DELETE CASCADE,
  weeks INTEGER NOT NULL CHECK (weeks BETWEEN 1 AND 8),
  amount NUMERIC(10,2) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'paid', 'live', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_featured_requests_status ON featured_requests (status, created_at);
