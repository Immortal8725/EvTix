-- Server-backed event-feed engagement (Like, Save, Going, Comments) and short videos on regular social posts.

ALTER TABLE social_posts
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS video_duration_sec INTEGER;

-- One row per person, event and engagement kind. Toggling removes the row.
CREATE TABLE IF NOT EXISTS event_engagements (
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL CHECK (kind IN ('LIKE', 'SAVE', 'GOING')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, user_id, kind)
);

CREATE INDEX IF NOT EXISTS idx_event_engagements_event_kind
  ON event_engagements (event_id, kind);

CREATE INDEX IF NOT EXISTS idx_event_engagements_user
  ON event_engagements (user_id, kind);

CREATE TABLE IF NOT EXISTS event_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body VARCHAR(500) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_event_comments_event_created
  ON event_comments (event_id, created_at DESC);
