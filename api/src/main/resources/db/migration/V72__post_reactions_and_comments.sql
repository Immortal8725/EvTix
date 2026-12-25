-- Emoji reactions (HEART, FIRE, CLAP, LAUGH, HYPE) and comments on community posts

CREATE TABLE IF NOT EXISTS social_post_reactions (
  post_id UUID NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji VARCHAR(16) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_social_post_reactions_post
  ON social_post_reactions (post_id);

-- Existing heart likes become HEART reactions so counts stay continuous.
INSERT INTO social_post_reactions (post_id, user_id, emoji, created_at)
SELECT post_id, user_id, 'HEART', created_at
FROM social_post_likes
ON CONFLICT (post_id, user_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS social_post_comments (
  id UUID PRIMARY KEY,
  post_id UUID NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  author_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_social_post_comments_post_created
  ON social_post_comments (post_id, created_at);

ALTER TABLE social_posts
  ADD COLUMN IF NOT EXISTS comment_count INT NOT NULL DEFAULT 0;

-- like_count now reflects the total number of reactions on the post.
UPDATE social_posts p
SET like_count = (SELECT COUNT(*) FROM social_post_reactions r WHERE r.post_id = p.id);
