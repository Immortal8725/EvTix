-- V83: optional GPS pin and Google Maps share link for Shops/Services/Restaurants and RSVP gatherings.
-- Events already store their pin in events.lat / events.lng, so they only gain the optional maps_url.
-- All columns are nullable, so every existing listing, gathering and event keeps working unchanged.

ALTER TABLE shops ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS maps_url TEXT;

ALTER TABLE rsvp_gatherings ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE rsvp_gatherings ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE rsvp_gatherings ADD COLUMN IF NOT EXISTS maps_url TEXT;

ALTER TABLE events ADD COLUMN IF NOT EXISTS maps_url TEXT;

ALTER TABLE shops DROP CONSTRAINT IF EXISTS shops_gps_chk;
ALTER TABLE shops ADD CONSTRAINT shops_gps_chk CHECK (
  (latitude IS NULL AND longitude IS NULL)
  OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
);

ALTER TABLE rsvp_gatherings DROP CONSTRAINT IF EXISTS rsvp_gatherings_gps_chk;
ALTER TABLE rsvp_gatherings ADD CONSTRAINT rsvp_gatherings_gps_chk CHECK (
  (latitude IS NULL AND longitude IS NULL)
  OR (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
);
