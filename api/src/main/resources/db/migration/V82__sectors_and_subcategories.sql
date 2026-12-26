-- V82: optional sector + sub-category for Services, Shops, Restaurants & Lounges.
-- Both columns are nullable: existing profiles keep working and are placed into a sector
-- automatically from their shop type and wording until the owner picks one.

ALTER TABLE shops ADD COLUMN IF NOT EXISTS sector VARCHAR(24);
ALTER TABLE shops ADD COLUMN IF NOT EXISTS sub_category VARCHAR(40);

ALTER TABLE shops DROP CONSTRAINT IF EXISTS shops_sector_chk;
ALTER TABLE shops ADD CONSTRAINT shops_sector_chk
  CHECK (sector IS NULL OR sector IN ('events', 'restaurants', 'services', 'shops', 'churches'));

CREATE INDEX IF NOT EXISTS idx_shops_sector ON shops (sector, sub_category) WHERE sector IS NOT NULL;

-- RSVP gatherings (parties, church/ministry gatherings) can record their sector, sub-category and
-- an optional recurring service schedule, e.g. "Every Sunday · 09:00".
ALTER TABLE rsvp_gatherings ADD COLUMN IF NOT EXISTS sector VARCHAR(24);
ALTER TABLE rsvp_gatherings ADD COLUMN IF NOT EXISTS sub_category VARCHAR(40);
ALTER TABLE rsvp_gatherings ADD COLUMN IF NOT EXISTS service_schedule VARCHAR(120);

ALTER TABLE rsvp_gatherings DROP CONSTRAINT IF EXISTS rsvp_gatherings_sector_chk;
ALTER TABLE rsvp_gatherings ADD CONSTRAINT rsvp_gatherings_sector_chk
  CHECK (sector IS NULL OR sector IN ('events', 'restaurants', 'services', 'shops', 'churches'));
