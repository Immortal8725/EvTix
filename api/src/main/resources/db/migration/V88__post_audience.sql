-- Who can see a post (Facebook-style audience). Existing posts stay public.
ALTER TABLE social_posts ADD COLUMN IF NOT EXISTS audience VARCHAR(16) NOT NULL DEFAULT 'PUBLIC';
ALTER TABLE social_posts DROP CONSTRAINT IF EXISTS social_posts_audience_check;
ALTER TABLE social_posts ADD CONSTRAINT social_posts_audience_check
  CHECK (audience IN ('PUBLIC', 'FOLLOWERS', 'CLOSE_FRIENDS', 'ONLY_SHOW', 'DONT_SHOW', 'ONLY_ME'));

-- People picked for "Only show to…" (INCLUDE) or "Don't show to…" (EXCLUDE).
CREATE TABLE IF NOT EXISTS social_post_audience_users (
  post_id UUID NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(8) NOT NULL CHECK (kind IN ('INCLUDE', 'EXCLUDE')),
  PRIMARY KEY (post_id, user_id)
);

-- Close Friends uses the existing close_friends table (V67).

-- Saved default audience ("Set as default audience").
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS default_post_audience VARCHAR(16) NOT NULL DEFAULT 'PUBLIC';
CREATE TABLE IF NOT EXISTS default_post_audience_users (
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(8) NOT NULL CHECK (kind IN ('INCLUDE', 'EXCLUDE')),
  PRIMARY KEY (owner_id, user_id)
);
