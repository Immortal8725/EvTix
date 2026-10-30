-- V48: organiser WhatsApp alerts (email fallback). One row per alert so it is only ever sent once.
-- (V46 live reports, V47 cashless/pricing/insurance.)
CREATE TABLE IF NOT EXISTS organiser_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  kind VARCHAR(30) NOT NULL CHECK (kind IN ('milestone', 'slow_sales', 'gate_queue')),
  alert_key VARCHAR(40) NOT NULL,
  channel VARCHAR(20) NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, kind, alert_key)
);
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS alerts_enabled BOOLEAN NOT NULL DEFAULT true;
