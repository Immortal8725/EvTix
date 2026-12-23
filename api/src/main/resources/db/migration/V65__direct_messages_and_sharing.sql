-- Azantix Social Phase 2: 1-on-1 Direct Messages & In-app Event/Story Sharing.

CREATE TABLE dm_threads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_a_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL CHECK (status IN ('ACTIVE', 'REQUEST', 'DECLINED')),
  initiator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (user_a_id < user_b_id),
  UNIQUE (user_a_id, user_b_id)
);

CREATE INDEX idx_dm_threads_user_a ON dm_threads (user_a_id, updated_at DESC);
CREATE INDEX idx_dm_threads_user_b ON dm_threads (user_b_id, updated_at DESC);

CREATE TABLE dm_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  thread_id UUID NOT NULL REFERENCES dm_threads(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body VARCHAR(1000) NOT NULL DEFAULT '',
  shared_event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  shared_story_event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);

CREATE INDEX idx_dm_messages_thread_created ON dm_messages (thread_id, created_at ASC);
CREATE INDEX idx_dm_messages_unread ON dm_messages (thread_id, sender_id) WHERE read_at IS NULL;
