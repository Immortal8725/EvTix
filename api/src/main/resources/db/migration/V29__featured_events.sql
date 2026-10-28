-- Home-page hero carousel: super admin can feature an event (hook for paid "Promoted" slots later).
ALTER TABLE events ADD COLUMN featured BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE events ADD COLUMN featured_until TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN featured_rank INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_events_featured ON events (featured) WHERE featured;
