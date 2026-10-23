-- Follow organisers, artists and venues. Alerts only: no posts from fans, no comments, no DMs.

CREATE TABLE artists (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(160) NOT NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,
  photo_url TEXT,
  bio TEXT,
  genres VARCHAR(255),
  socials TEXT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  owner_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  verified BOOLEAN NOT NULL DEFAULT false,
  claim_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  claim_note VARCHAR(500),
  claim_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE event_artists (
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (event_id, artist_id)
);
CREATE INDEX idx_event_artists_artist ON event_artists(artist_id);

ALTER TABLE venues ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE venues ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE venues ADD COLUMN IF NOT EXISTS lat NUMERIC(9,6);
ALTER TABLE venues ADD COLUMN IF NOT EXISTS lng NUMERIC(9,6);

-- Artist and venue follows. Organiser follows stay in organizer_follows.
CREATE TABLE profile_follows (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(12) NOT NULL CHECK (kind IN ('artist', 'venue')),
  profile_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, kind, profile_id)
);
CREATE INDEX idx_profile_follows_profile ON profile_follows(kind, profile_id);

-- Per-profile alert settings. SMS and WhatsApp are off unless the fan ticks them (POPIA s69).
CREATE TABLE follow_settings (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(12) NOT NULL,
  profile_id UUID NOT NULL,
  inapp BOOLEAN NOT NULL DEFAULT true,
  email BOOLEAN NOT NULL DEFAULT true,
  sms BOOLEAN NOT NULL DEFAULT false,
  whatsapp BOOLEAN NOT NULL DEFAULT false,
  near_only BOOLEAN NOT NULL DEFAULT false,
  lat NUMERIC(9,6),
  lng NUMERIC(9,6),
  radius_km NUMERIC(6,1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, kind, profile_id)
);

-- One row per alert sent: the dedupe key and the rate-limit counter.
CREATE TABLE follow_alerts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(12) NOT NULL,
  profile_id UUID NOT NULL,
  event_id UUID,
  alert VARCHAR(20) NOT NULL,
  dedupe_key VARCHAR(200) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_follow_alerts_user_time ON follow_alerts(user_id, created_at);

-- Event-level alert state so the scheduler fires each alert once.
CREATE TABLE event_follow_state (
  event_id UUID PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
  follower_presale_at TIMESTAMPTZ,
  public_sale_at TIMESTAMPTZ,
  onsale_sent_at TIMESTAMPTZ,
  low_stock_sent_at TIMESTAMPTZ,
  reminder_sent_at TIMESTAMPTZ
);

-- One-way profile wall: only the profile owner posts. Fans can view, share and report.
CREATE TABLE wall_posts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  kind VARCHAR(12) NOT NULL CHECK (kind IN ('artist', 'organiser', 'venue')),
  profile_id UUID NOT NULL,
  author_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  source VARCHAR(12) NOT NULL CHECK (source IN ('youtube', 'tiktok', 'instagram', 'upload')),
  embed_id VARCHAR(80),
  video_key TEXT,
  video_url TEXT,
  poster_key TEXT,
  poster_url TEXT,
  duration_seconds INTEGER,
  size_bytes BIGINT,
  caption VARCHAR(280),
  event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'removed', 'deleted')),
  report_count INTEGER NOT NULL DEFAULT 0,
  removed_reason VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_wall_posts_profile ON wall_posts(kind, profile_id, created_at DESC);

CREATE TABLE wall_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  post_id UUID NOT NULL REFERENCES wall_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason VARCHAR(40) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (post_id, user_id)
);
