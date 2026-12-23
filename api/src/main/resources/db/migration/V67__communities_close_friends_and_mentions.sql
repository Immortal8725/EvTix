-- Azantix Social Phase 4: Public Communities, Close Friends & @handle Mentions.

CREATE TABLE communities (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  slug VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  category VARCHAR(16) NOT NULL CHECK (category IN ('CITY', 'CAMPUS', 'INTEREST')),
  city VARCHAR(64) NOT NULL DEFAULT '',
  description VARCHAR(280) NOT NULL DEFAULT '',
  creator_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_communities_category ON communities (category, created_at DESC);

CREATE TABLE community_members (
  community_id UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(16) NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('OWNER', 'MODERATOR', 'MEMBER')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (community_id, user_id)
);

CREATE INDEX idx_community_members_user ON community_members (user_id, joined_at DESC);

CREATE TABLE community_posts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  community_id UUID NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body VARCHAR(1000) NOT NULL,
  event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_community_posts_comm_created ON community_posts (community_id, created_at DESC);

-- Starter South African city, campus and interest clubs (no synthetic events).
INSERT INTO communities (slug, name, category, city, description)
VALUES
  ('pretoria-amapiano', 'Pretoria Amapiano', 'CITY', 'Pretoria', 'Amapiano sessions, rooftop nights and weekend line-ups across Pretoria and Tshwane.'),
  ('tut-students', 'TUT Students', 'CAMPUS', 'Pretoria', 'Tshwane University of Technology campus gigs, student nights and society socials.'),
  ('joburg-comedy', 'Joburg Comedy', 'INTEREST', 'Johannesburg', 'Stand-up nights, open mics and live comedy shows around Jozi.'),
  ('cape-town-groove', 'Cape Town Groove', 'CITY', 'Cape Town', 'Sunset sets, live bands and weekend groove across the Mother City.')
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE close_friends (
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (owner_id, friend_id),
  CHECK (owner_id <> friend_id)
);

ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS attendance_visibility VARCHAR(16) NOT NULL DEFAULT 'FRIENDS'
  CHECK (attendance_visibility IN ('PUBLIC', 'FRIENDS', 'CLOSE_FRIENDS'));

CREATE TABLE user_mentions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mentioned_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type VARCHAR(24) NOT NULL CHECK (source_type IN ('REVIEW', 'STORY', 'COMMUNITY_POST', 'DM')),
  source_id VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_mentions_mentioned ON user_mentions (mentioned_user_id, created_at DESC);
