ALTER TABLE users ADD COLUMN campus VARCHAR(80);
ALTER TABLE users ADD COLUMN campus_email VARCHAR(255);
ALTER TABLE users ADD COLUMN campus_verified BOOLEAN DEFAULT false;
ALTER TABLE users ADD COLUMN country VARCHAR(2) DEFAULT 'ZA';
ALTER TABLE users ADD COLUMN preferred_currency VARCHAR(3) DEFAULT 'ZAR';

ALTER TABLE events ADD COLUMN country VARCHAR(2) DEFAULT 'ZA';
ALTER TABLE events ADD COLUMN currency VARCHAR(3) DEFAULT 'ZAR';
ALTER TABLE events ADD COLUMN community VARCHAR(80);
ALTER TABLE events ADD COLUMN campus VARCHAR(80);
ALTER TABLE events ADD COLUMN venue_slug VARCHAR(150);
ALTER TABLE events ADD COLUMN music_rights BOOLEAN DEFAULT false;
ALTER TABLE events ADD COLUMN student_gated BOOLEAN DEFAULT false;
ALTER TABLE events ADD COLUMN white_label BOOLEAN DEFAULT false;

ALTER TABLE ticket_types ADD COLUMN student_only BOOLEAN DEFAULT false;
ALTER TABLE ticket_types ADD COLUMN suggested_price DECIMAL(10,2);

ALTER TABLE tickets ADD COLUMN nfc_uid VARCHAR(64);
CREATE UNIQUE INDEX idx_tickets_nfc ON tickets(nfc_uid) WHERE nfc_uid IS NOT NULL;

ALTER TABLE orders ADD COLUMN rights_levy DECIMAL(10,2) DEFAULT 0;
ALTER TABLE orders ADD COLUMN addons_total DECIMAL(10,2) DEFAULT 0;
ALTER TABLE orders ADD COLUMN currency VARCHAR(3) DEFAULT 'ZAR';
ALTER TABLE orders ADD COLUMN fx_rate DECIMAL(12,6) DEFAULT 1;

ALTER TABLE payouts ADD COLUMN reserved_amount DECIMAL(12,2) DEFAULT 0;
ALTER TABLE payouts ADD COLUMN reserved_until TIMESTAMPTZ;
ALTER TABLE payouts ADD COLUMN kind VARCHAR(20) DEFAULT 'sale';

CREATE TABLE venues (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID REFERENCES organizers(id) NOT NULL,
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(150) UNIQUE NOT NULL,
  city VARCHAR(100),
  country VARCHAR(2) DEFAULT 'ZA',
  tagline TEXT,
  brand_color VARCHAR(20) DEFAULT '#e4b93b',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE service_vendors (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) UNIQUE NOT NULL,
  trade VARCHAR(50) NOT NULL,
  business_name VARCHAR(255) NOT NULL,
  city VARCHAR(100),
  verified BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE service_jobs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID REFERENCES organizers(id) NOT NULL,
  event_id UUID REFERENCES events(id),
  title VARCHAR(200) NOT NULL,
  trade VARCHAR(50) NOT NULL,
  budget DECIMAL(12,2) NOT NULL,
  description TEXT,
  status VARCHAR(20) DEFAULT 'open',
  awarded_bid_id UUID,
  escrow_amount DECIMAL(12,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE service_bids (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_id UUID REFERENCES service_jobs(id) ON DELETE CASCADE,
  vendor_id UUID REFERENCES service_vendors(id) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  note TEXT,
  status VARCHAR(20) DEFAULT 'submitted',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE service_milestones (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  job_id UUID REFERENCES service_jobs(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  released_at TIMESTAMPTZ
);

CREATE TABLE stokvels (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  leader_id UUID REFERENCES users(id) NOT NULL,
  event_id UUID REFERENCES events(id) NOT NULL,
  ticket_type_id UUID REFERENCES ticket_types(id) NOT NULL,
  name VARCHAR(200) NOT NULL,
  target_amount DECIMAL(12,2) NOT NULL,
  target_tickets INTEGER NOT NULL,
  status VARCHAR(20) DEFAULT 'saving',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE stokvel_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  stokvel_id UUID REFERENCES stokvels(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id),
  phone VARCHAR(15) NOT NULL,
  contributed DECIMAL(12,2) DEFAULT 0,
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE stokvel_contributions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  stokvel_id UUID REFERENCES stokvels(id) ON DELETE CASCADE,
  member_id UUID REFERENCES stokvel_members(id),
  amount DECIMAL(12,2) NOT NULL,
  method VARCHAR(30),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE memory_posts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID REFERENCES events(id) NOT NULL,
  user_id UUID REFERENCES users(id) NOT NULL,
  caption TEXT,
  image_url VARCHAR(700) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE drink_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID REFERENCES events(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  is_active BOOLEAN DEFAULT true
);

CREATE TABLE order_addons (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  drink_item_id UUID REFERENCES drink_items(id),
  name VARCHAR(100) NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL
);

CREATE TABLE organizer_advances (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID REFERENCES organizers(id) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  status VARCHAR(20) DEFAULT 'paid',
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_events_country ON events(country, status);
CREATE INDEX idx_events_venue_slug ON events(venue_slug);
CREATE INDEX idx_jobs_status ON service_jobs(status);
CREATE INDEX idx_memory_event ON memory_posts(event_id, created_at DESC);
