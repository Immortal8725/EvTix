-- Nearby alerts: when a buyer moves to a new area, one short digest of upcoming events there that match
-- what they follow. Opt-in only (POPIA s69/s11): off by default, consent time recorded, deletable.
-- We keep ONE coarse area per person (a city name and a ~5 km grid cell) and when it last changed.
-- No coordinates trail, no history of places: every new area overwrites the last one.

CREATE TABLE nearby_alert_prefs (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  radius_km INT NOT NULL DEFAULT 30 CHECK (radius_km BETWEEN 5 AND 100),
  -- Event categories the buyer ticked as interesting, comma-separated (e.g. "music,comedy").
  categories VARCHAR(300),
  -- The coarse area: nearest known town (may be NULL in the bush) and a 0.05 degree cell centre.
  area_city VARCHAR(80),
  area_cell_lat NUMERIC(6,2),
  area_cell_lng NUMERIC(6,2),
  area_changed_at TIMESTAMPTZ,
  -- One digest per area change: a digest is only allowed when last_digest_at is older than area_changed_at.
  last_digest_at TIMESTAMPTZ,
  consent_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Dedupe: the same event is never sent twice to the same person by nearby alerts.
CREATE TABLE nearby_alert_sent (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, event_id)
);

-- Daily cap counter. Holds no place, only when a digest went out and how many events it named.
CREATE TABLE nearby_alert_digests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_count INT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX nearby_alert_digests_user ON nearby_alert_digests(user_id, sent_at);

-- Push hook: device or browser tokens for Firebase Cloud Messaging. Nothing is sent until FCM keys are set.
CREATE TABLE push_tokens (
  token VARCHAR(4096) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform VARCHAR(10) NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX push_tokens_user ON push_tokens(user_id);
