-- For You / Following feed algorithm: server-side interaction log and negative feed signals.

CREATE TABLE IF NOT EXISTS feed_interactions (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  visitor_key VARCHAR(64),
  target_type VARCHAR(16) NOT NULL,
  target_id UUID NOT NULL,
  action VARCHAR(24) NOT NULL,
  city VARCHAR(120),
  metadata_json TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feed_interactions_user_created
  ON feed_interactions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_feed_interactions_target
  ON feed_interactions (target_type, target_id, action);

-- Negative signals: HIDE_POST (target_value = post id) and MUTE_AUTHOR (target_value = author user id).
CREATE TABLE IF NOT EXISTS user_feed_preferences (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(24) NOT NULL,
  target_value VARCHAR(128) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, kind, target_value)
);
