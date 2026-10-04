CREATE TABLE crew_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) UNIQUE NOT NULL,
  roles VARCHAR(120) NOT NULL,
  city VARCHAR(100),
  bio TEXT,
  day_rate DECIMAL(12,2),
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE crew_needs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID REFERENCES organizers(id) NOT NULL,
  event_id UUID REFERENCES events(id) NOT NULL,
  role VARCHAR(50) NOT NULL,
  shift VARCHAR(40) NOT NULL,
  headcount INTEGER NOT NULL DEFAULT 1,
  rate DECIMAL(12,2) NOT NULL,
  note TEXT,
  status VARCHAR(20) DEFAULT 'open',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE crew_responses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  need_id UUID REFERENCES crew_needs(id) ON DELETE CASCADE,
  crew_id UUID REFERENCES crew_members(id) NOT NULL,
  kind VARCHAR(20) NOT NULL,
  amount DECIMAL(12,2),
  note TEXT,
  status VARCHAR(20) DEFAULT 'open',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (need_id, crew_id)
);

CREATE TABLE crew_bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID REFERENCES organizers(id) NOT NULL,
  event_id UUID REFERENCES events(id) NOT NULL,
  crew_id UUID REFERENCES crew_members(id) NOT NULL,
  need_id UUID REFERENCES crew_needs(id),
  response_id UUID REFERENCES crew_responses(id),
  role VARCHAR(50) NOT NULL,
  shift VARCHAR(40) NOT NULL,
  rate DECIMAL(12,2) NOT NULL,
  source VARCHAR(20) NOT NULL,
  status VARCHAR(20) DEFAULT 'booked',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_crew_status ON crew_members(status);
CREATE INDEX idx_crew_needs_status ON crew_needs(status);
CREATE INDEX idx_crew_needs_event ON crew_needs(event_id, role, shift);
CREATE INDEX idx_crew_bookings_event ON crew_bookings(event_id, crew_id);
