-- V84: Event ratings & reviews (with optional photo), organiser rating badges, and ratings for
-- public RSVP gatherings (Churches & Faith and other public gatherings).
-- V83 is reserved for a parallel branch (GPS / Google Maps links); this migration only adds new
-- tables and indexes and does not depend on V83, so V82 -> V84 and V82 -> V83 -> V84 both work.

CREATE TABLE IF NOT EXISTS event_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stars INT NOT NULL CHECK (stars >= 1 AND stars <= 5),
  comment TEXT,
  photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_ratings_event_created ON event_ratings (event_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_event_ratings_user ON event_ratings (user_id);

-- Only public gatherings / churches accept ratings; private or invite-only parties & weddings stay un-rated.
CREATE TABLE IF NOT EXISTS rsvp_gathering_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gathering_id UUID NOT NULL REFERENCES rsvp_gatherings(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stars INT NOT NULL CHECK (stars >= 1 AND stars <= 5),
  comment TEXT,
  photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (gathering_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_rsvp_gathering_ratings_gathering_created ON rsvp_gathering_ratings (gathering_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rsvp_gathering_ratings_user ON rsvp_gathering_ratings (user_id);
