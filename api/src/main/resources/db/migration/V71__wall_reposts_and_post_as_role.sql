-- Profile Wall reposts (posts, shops, events) and Post-As role support

ALTER TABLE social_posts
  ADD COLUMN IF NOT EXISTS repost_of_post_id UUID REFERENCES social_posts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS repost_shop_id UUID REFERENCES shops(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS repost_event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS repost_count INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_social_posts_author_wall
  ON social_posts (author_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_social_posts_repost_of
  ON social_posts (repost_of_post_id)
  WHERE repost_of_post_id IS NOT NULL;
