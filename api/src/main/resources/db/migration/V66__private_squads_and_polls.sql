-- Azantix Social Phase 3: Private Squads, Event Planning, Group Chat & Polls.

CREATE TABLE squads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(80) NOT NULL,
  description VARCHAR(240) NOT NULL DEFAULT '',
  invite_code VARCHAR(24) NOT NULL UNIQUE,
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_squads_creator ON squads (creator_id, created_at DESC);
CREATE INDEX idx_squads_event ON squads (event_id) WHERE event_id IS NOT NULL;

CREATE TABLE squad_members (
  squad_id UUID NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role VARCHAR(16) NOT NULL CHECK (role IN ('OWNER', 'MEMBER')),
  rsvp_status VARCHAR(16) NOT NULL DEFAULT 'DECIDING' CHECK (rsvp_status IN ('GOING', 'INTERESTED', 'DECIDING')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (squad_id, user_id)
);

CREATE INDEX idx_squad_members_user ON squad_members (user_id, joined_at DESC);

CREATE TABLE squad_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  squad_id UUID NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body VARCHAR(1000) NOT NULL DEFAULT '',
  shared_event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_squad_messages_squad_created ON squad_messages (squad_id, created_at ASC);

CREATE TABLE squad_polls (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  squad_id UUID NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  question VARCHAR(160) NOT NULL,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  closed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_squad_polls_squad ON squad_polls (squad_id, created_at DESC);

CREATE TABLE squad_poll_options (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  poll_id UUID NOT NULL REFERENCES squad_polls(id) ON DELETE CASCADE,
  label VARCHAR(120) NOT NULL,
  event_id UUID REFERENCES events(id) ON DELETE SET NULL
);

CREATE INDEX idx_squad_poll_options_poll ON squad_poll_options (poll_id);

CREATE TABLE squad_poll_votes (
  poll_id UUID NOT NULL REFERENCES squad_polls(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES squad_poll_options(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (poll_id, user_id)
);
