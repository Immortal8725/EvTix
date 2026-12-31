-- V86: Web Push notification subscriptions (browser push for RSVP responses, table requests and booking/quote requests).
-- V85 is reserved for a parallel branch (Verified badges / Legal polish); this migration only adds a new
-- table and index and does not depend on V85, so V84 -> V86 and V84 -> V85 -> V86 both work.

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions (user_id);
