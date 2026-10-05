ALTER TABLE events ADD COLUMN queue_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE events ADD COLUMN queue_starts_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN queue_batch_size INTEGER NOT NULL DEFAULT 25;
ALTER TABLE events ADD COLUMN queue_batch_seconds INTEGER NOT NULL DEFAULT 60;
ALTER TABLE events ADD COLUMN seal_hours_before INTEGER;

ALTER TABLE orders ADD COLUMN channel VARCHAR(20) NOT NULL DEFAULT 'online';
ALTER TABLE orders ADD COLUMN door_staff_id UUID;
ALTER TABLE orders ADD COLUMN door_tender VARCHAR(20);
ALTER TABLE orders ADD COLUMN buyer_name VARCHAR(120);
ALTER TABLE orders ADD COLUMN resale_listing_id UUID;

ALTER TABLE tickets ADD COLUMN unseals_at TIMESTAMPTZ;
ALTER TABLE tickets ADD COLUMN seat_id UUID;
ALTER TABLE tickets ADD COLUMN seat_label VARCHAR(80);
ALTER TABLE tickets ADD COLUMN holder_name VARCHAR(120);

CREATE TABLE event_embed_origins (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID REFERENCES events(id) ON DELETE CASCADE NOT NULL,
  origin VARCHAR(300) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (event_id, origin)
);

CREATE TABLE drop_queue_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID REFERENCES events(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES users(id) NOT NULL,
  position INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'waiting',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  admitted_at TIMESTAMPTZ,
  admit_expires_at TIMESTAMPTZ,
  UNIQUE (event_id, user_id)
);

CREATE INDEX idx_drop_queue_event ON drop_queue_entries(event_id, status, position);

CREATE TABLE revoked_qr_seeds (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id UUID REFERENCES tickets(id) NOT NULL,
  qr_seed VARCHAR(64) NOT NULL,
  reason VARCHAR(40) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_revoked_qr_seed ON revoked_qr_seeds(ticket_id, qr_seed);

CREATE TABLE seat_sections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID REFERENCES events(id) ON DELETE CASCADE NOT NULL,
  name VARCHAR(80) NOT NULL,
  price DECIMAL(10,2) NOT NULL CHECK (price >= 0),
  colour VARCHAR(20) DEFAULT '#e4b93b',
  sort_order INTEGER DEFAULT 0,
  ticket_type_id UUID REFERENCES ticket_types(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_seat_sections_event ON seat_sections(event_id, sort_order);

CREATE TABLE seats (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  section_id UUID REFERENCES seat_sections(id) ON DELETE CASCADE NOT NULL,
  event_id UUID REFERENCES events(id) ON DELETE CASCADE NOT NULL,
  row_label VARCHAR(12) NOT NULL,
  seat_number INTEGER NOT NULL CHECK (seat_number > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'available',
  hold_order_id UUID,
  hold_expires_at TIMESTAMPTZ,
  ticket_id UUID,
  UNIQUE (section_id, row_label, seat_number)
);

CREATE INDEX idx_seats_event_status ON seats(event_id, status);
CREATE INDEX idx_seats_hold_order ON seats(hold_order_id);

CREATE TABLE door_audit (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID REFERENCES events(id) NOT NULL,
  staff_user_id UUID NOT NULL,
  action VARCHAR(40) NOT NULL,
  tender VARCHAR(20),
  amount DECIMAL(10,2),
  order_id UUID,
  badge_id UUID,
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_door_audit_event ON door_audit(event_id, created_at DESC);

CREATE TABLE door_badges (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID REFERENCES events(id) NOT NULL,
  staff_user_id UUID NOT NULL,
  kind VARCHAR(20) NOT NULL,
  holder_name VARCHAR(120) NOT NULL,
  detail VARCHAR(200),
  code VARCHAR(24) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_door_badges_event ON door_badges(event_id, created_at DESC);
