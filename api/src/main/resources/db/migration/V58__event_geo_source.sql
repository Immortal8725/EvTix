-- Where an event's lat/lng came from, so the all-locations map can tell a pin an organiser dropped from a point a
-- venue lookup found. No coordinate is ever guessed: events without a point stay NULL and the map shows them at
-- the city centre on the heat layer only (worked out when the map is read, never stored here).
ALTER TABLE events ADD COLUMN geo_source VARCHAR(16);
ALTER TABLE events ADD COLUMN geo_note VARCHAR(300);
UPDATE events SET geo_source = 'pin' WHERE lat IS NOT NULL AND lng IS NOT NULL AND geo_source IS NULL;
ALTER TABLE events ADD CONSTRAINT events_geo_source_chk CHECK (geo_source IS NULL OR geo_source IN ('pin', 'geocoded'));
