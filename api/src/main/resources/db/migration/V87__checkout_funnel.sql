-- V87: checkout drop-off tracking. One row per checkout attempt (order), plus a stage history.
-- Minimal data only: no card details, no gateway payloads, no contact details.

CREATE TABLE IF NOT EXISTS checkout_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  organizer_id UUID,
  buyer_id UUID REFERENCES users(id) ON DELETE SET NULL,
  provider VARCHAR(30),
  provider_ref VARCHAR(255),
  stage VARCHAR(32) NOT NULL DEFAULT 'STARTED',
  redirected BOOLEAN NOT NULL DEFAULT FALSE,
  channel VARCHAR(40),
  failure_reason VARCHAR(240),
  amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  currency VARCHAR(3) NOT NULL DEFAULT 'ZAR',
  preference VARCHAR(32),
  preference_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  redirected_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_checkout_attempts_started ON checkout_attempts (started_at);
CREATE INDEX IF NOT EXISTS idx_checkout_attempts_event ON checkout_attempts (event_id);
CREATE INDEX IF NOT EXISTS idx_checkout_attempts_organizer ON checkout_attempts (organizer_id);
CREATE INDEX IF NOT EXISTS idx_checkout_attempts_open ON checkout_attempts (last_activity_at) WHERE stage IN ('STARTED', 'REDIRECTED_TO_PAYSTACK');

CREATE TABLE IF NOT EXISTS checkout_stage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES checkout_attempts(id) ON DELETE CASCADE,
  stage VARCHAR(32) NOT NULL,
  provider VARCHAR(30),
  channel VARCHAR(40),
  reason VARCHAR(240),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (attempt_id, stage)
);

CREATE INDEX IF NOT EXISTS idx_checkout_stage_events_attempt ON checkout_stage_events (attempt_id);
