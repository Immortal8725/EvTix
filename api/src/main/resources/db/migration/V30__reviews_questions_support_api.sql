-- Seat planner layout: aisles, stage marker and section position (drag-and-drop planner).
ALTER TABLE seat_sections ADD COLUMN layout TEXT;
ALTER TABLE events ADD COLUMN seat_stage TEXT;

-- Reviews: only ticket holders who were scanned in can review, after the event ends.
CREATE TABLE event_reviews (
  id UUID PRIMARY KEY,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  organizer_id UUID NOT NULL,
  user_id UUID NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment VARCHAR(1000),
  status VARCHAR(20) NOT NULL DEFAULT 'visible',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  moderated_at TIMESTAMPTZ,
  UNIQUE (event_id, user_id)
);
CREATE INDEX idx_reviews_event ON event_reviews(event_id, status);
CREATE INDEX idx_reviews_org ON event_reviews(organizer_id, status);

-- Custom checkout questions. purpose tells the buyer why it is asked (POPIA).
CREATE TABLE event_questions (
  id UUID PRIMARY KEY,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  ticket_type_id UUID,
  label VARCHAR(200) NOT NULL,
  kind VARCHAR(10) NOT NULL CHECK (kind IN ('text','choice','yesno')),
  options TEXT,
  required BOOLEAN NOT NULL DEFAULT FALSE,
  purpose VARCHAR(200) NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_questions_event ON event_questions(event_id, sort_order);

CREATE TABLE order_answers (
  order_id UUID NOT NULL,
  question_id UUID NOT NULL REFERENCES event_questions(id) ON DELETE CASCADE,
  answer VARCHAR(500) NOT NULL,
  PRIMARY KEY (order_id, question_id)
);

-- Help centre support requests.
CREATE TABLE support_requests (
  id UUID PRIMARY KEY,
  user_id UUID,
  name VARCHAR(120) NOT NULL,
  contact VARCHAR(160) NOT NULL,
  topic VARCHAR(30) NOT NULL,
  event_id UUID,
  message VARCHAR(2000) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  admin_note VARCHAR(1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_support_status ON support_requests(status, created_at);

-- Organiser API keys. Only a SHA-256 hash is stored; the key is shown once.
CREATE TABLE organizer_api_keys (
  id UUID PRIMARY KEY,
  organizer_id UUID NOT NULL,
  name VARCHAR(80) NOT NULL,
  prefix VARCHAR(16) NOT NULL,
  key_hash VARCHAR(64) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);
CREATE INDEX idx_api_keys_org ON organizer_api_keys(organizer_id);
