-- Full-screen New post composer metadata: feeling/activity, tagged people, text-post background and a linked event.
-- All columns are nullable so existing posts and older clients keep working unchanged.

ALTER TABLE social_posts
  ADD COLUMN IF NOT EXISTS feeling VARCHAR(80),
  ADD COLUMN IF NOT EXISTS tagged_handles TEXT,
  ADD COLUMN IF NOT EXISTS background_style VARCHAR(40),
  ADD COLUMN IF NOT EXISTS linked_event_id UUID REFERENCES events(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_social_posts_linked_event
  ON social_posts (linked_event_id)
  WHERE linked_event_id IS NOT NULL;
