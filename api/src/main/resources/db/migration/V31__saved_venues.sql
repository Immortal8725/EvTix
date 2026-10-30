-- Saved venues: an organiser's reusable seat layout. Events get a copy, so editing an event never changes the venue.
CREATE TABLE saved_venues (
  id UUID PRIMARY KEY,
  organizer_id UUID NOT NULL,
  name VARCHAR(120) NOT NULL,
  address VARCHAR(200),
  city VARCHAR(80),
  plan TEXT NOT NULL,
  seat_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_saved_venues_org ON saved_venues(organizer_id, name);
