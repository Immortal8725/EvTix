-- Crew profiles: individual or company, approximate base area (coordinates rounded to ~1 km and never returned),
-- travel radius, PSIRA number for security, and portfolios. Hire requests become crew_bookings (shifts) on acceptance.
ALTER TABLE crew_members ADD COLUMN IF NOT EXISTS kind VARCHAR(20) DEFAULT 'individual';
ALTER TABLE crew_members ADD COLUMN IF NOT EXISTS company_name VARCHAR(160);
ALTER TABLE crew_members ADD COLUMN IF NOT EXISTS team_size INTEGER;
ALTER TABLE crew_members ADD COLUMN IF NOT EXISTS headline VARCHAR(140);
ALTER TABLE crew_members ADD COLUMN IF NOT EXISTS area VARCHAR(100);
ALTER TABLE crew_members ADD COLUMN IF NOT EXISTS base_lat DECIMAL(8,2);
ALTER TABLE crew_members ADD COLUMN IF NOT EXISTS base_lng DECIMAL(8,2);
ALTER TABLE crew_members ADD COLUMN IF NOT EXISTS travel_km INTEGER DEFAULT 40;
ALTER TABLE crew_members ADD COLUMN IF NOT EXISTS psira_number VARCHAR(20);
ALTER TABLE crew_members ADD COLUMN IF NOT EXISTS years_experience INTEGER;

CREATE TABLE IF NOT EXISTS crew_portfolio (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  crew_id UUID NOT NULL REFERENCES crew_members(id) ON DELETE CASCADE,
  kind VARCHAR(20) NOT NULL,
  url TEXT NOT NULL,
  caption VARCHAR(160),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_crew_portfolio_crew ON crew_portfolio(crew_id);

CREATE TABLE IF NOT EXISTS crew_hire_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID NOT NULL REFERENCES organizers(id),
  event_id UUID NOT NULL REFERENCES events(id),
  crew_id UUID NOT NULL REFERENCES crew_members(id),
  role VARCHAR(50) NOT NULL,
  shift VARCHAR(40) NOT NULL,
  rate DECIMAL(12,2) NOT NULL,
  message TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  distance_km INTEGER,
  booking_id UUID REFERENCES crew_bookings(id),
  decline_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_hire_crew ON crew_hire_requests(crew_id, status);
CREATE INDEX IF NOT EXISTS idx_hire_org ON crew_hire_requests(organizer_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_hire_pending ON crew_hire_requests(event_id, crew_id, role, shift) WHERE status = 'pending';
