-- Server-backed 24-hour user Stories, plus Recurring Stories for Premier Promoter (Tier 3) organisers.

CREATE TABLE IF NOT EXISTS user_stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  image_url TEXT,
  caption VARCHAR(280),
  background_style VARCHAR(32),
  linked_event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  recurrence_rule VARCHAR(16) NOT NULL DEFAULT 'NONE',
  recurrence_days VARCHAR(64),
  recurrence_active BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  last_published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT user_stories_recurrence_rule_chk CHECK (recurrence_rule IN ('NONE', 'DAILY', 'WEEKLY')),
  CONSTRAINT user_stories_content_chk CHECK (
    (image_url IS NOT NULL AND btrim(image_url) <> '') OR (caption IS NOT NULL AND btrim(caption) <> '')
  )
);

CREATE INDEX IF NOT EXISTS idx_user_stories_expires_at ON user_stories (expires_at) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_stories_recurrence_active ON user_stories (recurrence_active) WHERE deleted_at IS NULL AND recurrence_rule <> 'NONE';
CREATE INDEX IF NOT EXISTS idx_user_stories_user_id ON user_stories (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS story_reactions (
  story_id UUID NOT NULL REFERENCES user_stories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji VARCHAR(16) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (story_id, user_id),
  CONSTRAINT story_reactions_emoji_chk CHECK (emoji IN ('HEART', 'FIRE', 'CLAP', 'LAUGH', 'HYPE'))
);

CREATE TABLE IF NOT EXISTS story_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id UUID NOT NULL REFERENCES user_stories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body VARCHAR(280) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_story_replies_story_created ON story_replies (story_id, created_at);

CREATE TABLE IF NOT EXISTS story_views (
  story_id UUID NOT NULL REFERENCES user_stories(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (story_id, user_id)
);
