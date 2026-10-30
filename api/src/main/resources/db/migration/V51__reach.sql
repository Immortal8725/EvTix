-- WhatsApp bot: one conversation row per phone, and every inbound message id once (Meta retries webhooks).
CREATE TABLE whatsapp_sessions (
  phone VARCHAR(20) PRIMARY KEY,
  last_event_ids TEXT NOT NULL DEFAULT '',
  picked_event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE whatsapp_inbound (
  message_id VARCHAR(128) PRIMARY KEY,
  phone VARCHAR(20) NOT NULL,
  body TEXT,
  reply TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Rewards: an append-only points history. (user, reason, ref) is unique so a re-sync never double-awards.
CREATE TABLE reward_points (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  points INTEGER NOT NULL,
  reason VARCHAR(30) NOT NULL,
  ref VARCHAR(80) NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, reason, ref)
);
CREATE INDEX idx_reward_points_user ON reward_points(user_id, created_at DESC);

-- "Friends going" is off until the person switches it on.
ALTER TABLE users ADD COLUMN IF NOT EXISTS friends_going_opt_in BOOLEAN NOT NULL DEFAULT false;
