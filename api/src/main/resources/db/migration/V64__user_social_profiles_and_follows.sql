-- Azantix Social Phase 1: server-side public profiles and Instagram-style follows (mutual accepted = Friends).

CREATE TABLE user_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  handle VARCHAR(32) NOT NULL,
  display_name VARCHAR(80) NOT NULL,
  bio VARCHAR(200) NOT NULL DEFAULT '',
  avatar_url TEXT,
  is_private BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_user_profiles_handle_lower ON user_profiles (lower(handle));
CREATE INDEX idx_user_profiles_display_name_lower ON user_profiles (lower(display_name));

-- Backfill existing users with guaranteed-unique lowercase handles derived from name/email + id suffix.
INSERT INTO user_profiles (user_id, handle, display_name, bio, is_private)
SELECT
  u.id,
  left(
    coalesce(
      nullif(
        regexp_replace(
          lower(
            coalesce(
              nullif(trim(coalesce(u.first_name, '') || '_' || coalesce(u.last_name, '')), '_'),
              split_part(coalesce(u.email, ''), '@', 1),
              'member'
            )
          ),
          '[^a-z0-9_]+',
          '',
          'g'
        ),
        ''
      ),
      'member'
    ),
    20
  ) || '_' || substr(replace(u.id::text, '-', ''), 1, 6),
  left(
    coalesce(
      nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''),
      nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
      'Azantix member'
    ),
    80
  ),
  '',
  FALSE
FROM users u
ON CONFLICT (user_id) DO NOTHING;

CREATE TABLE user_follows (
  follower_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL CHECK (status IN ('ACCEPTED', 'PENDING')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

CREATE INDEX idx_user_follows_following_status ON user_follows (following_id, status, created_at DESC);
CREATE INDEX idx_user_follows_follower_status ON user_follows (follower_id, status, created_at DESC);
