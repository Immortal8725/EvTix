-- Campus attendance registers on free events: a claimed free ticket is the RSVP, a check-in marks the register.

ALTER TABLE events ADD COLUMN IF NOT EXISTS attendance_register BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE events ADD COLUMN IF NOT EXISTS attendance_radius_m INTEGER NOT NULL DEFAULT 300;

-- Save-once student profile (POPIA: minimal fields, explicit consent timestamp).
CREATE TABLE student_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  student_number VARCHAR(32) NOT NULL,
  institution VARCHAR(80) NOT NULL,
  uni_email VARCHAR(160),
  email_verified BOOLEAN NOT NULL DEFAULT false,
  consent_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_student_number_inst ON student_profiles(institution, student_number);

-- One-time link between a physical student card (barcode or NFC UID) and a user. Only a SHA-256 hash is stored.
CREATE TABLE student_cards (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_hash VARCHAR(64) NOT NULL UNIQUE,
  kind VARCHAR(16) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_student_cards_user ON student_cards(user_id);

-- One attendance row per (event, student). First check-in wins; later ones are ignored (server-side dedupe).
CREATE TABLE attendance (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticket_id UUID REFERENCES tickets(id) ON DELETE SET NULL,
  method VARCHAR(16) NOT NULL,
  staff_id UUID,
  checked_in_at TIMESTAMPTZ NOT NULL,
  lat NUMERIC(9,6),
  lng NUMERIC(9,6),
  distance_m INTEGER,
  flagged BOOLEAN NOT NULL DEFAULT false,
  flag_reason VARCHAR(160),
  client_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_attendance_event ON attendance(event_id);
CREATE INDEX idx_attendance_coords ON attendance(checked_in_at) WHERE lat IS NOT NULL;

-- Recurring events (weekly classes, society meetings, Sunday services, multi-week exhibitions).
-- One free series pass (the ticket) covers every session; the register is kept per session.
ALTER TABLE events ADD COLUMN IF NOT EXISTS repeat_rule VARCHAR(16) NOT NULL DEFAULT 'none'; -- none | daily | weekly | dates
ALTER TABLE events ADD COLUMN IF NOT EXISTS repeat_until DATE;                                -- null = no end
ALTER TABLE events ADD COLUMN IF NOT EXISTS repeat_dates TEXT;                                -- custom: comma-separated ISO dates

CREATE TABLE event_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'scheduled', -- scheduled | cancelled
  edited BOOLEAN NOT NULL DEFAULT false,
  note VARCHAR(200),
  poster_url VARCHAR(700), -- optional per-session poster; null = use the series poster
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_event_session_start UNIQUE (event_id, starts_at)
);
CREATE INDEX idx_event_sessions_event_start ON event_sessions(event_id, starts_at);

ALTER TABLE attendance ADD COLUMN session_id UUID REFERENCES event_sessions(id) ON DELETE CASCADE;
-- One row per student per session (or per event when it isn't a series).
CREATE UNIQUE INDEX uq_attendance_event_user_session
  ON attendance(event_id, user_id, COALESCE(session_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX idx_attendance_session ON attendance(session_id);

-- Self check-in (screen QR / NFC). NULL = default: on for free events, off for paid events.
ALTER TABLE events ADD COLUMN IF NOT EXISTS self_checkin BOOLEAN;

-- Lost-phone entry: ID/passport kept only as an HMAC (server secret) plus the last 4 for display. Backup code hashed.
ALTER TABLE users ADD COLUMN IF NOT EXISTS id_doc_kind VARCHAR(10);
ALTER TABLE users ADD COLUMN IF NOT EXISTS id_doc_hash VARCHAR(128);
ALTER TABLE users ADD COLUMN IF NOT EXISTS id_doc_last4 VARCHAR(4);
ALTER TABLE users ADD COLUMN IF NOT EXISTS id_doc_consent_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS backup_code_hash VARCHAR(128);
ALTER TABLE users ADD COLUMN IF NOT EXISTS backup_code_set_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS ux_users_id_doc_hash ON users(id_doc_hash) WHERE id_doc_hash IS NOT NULL;
