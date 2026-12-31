-- Admin-controlled Verified badges (V85).
-- Neither shops nor organizers had a verification flag before this migration
-- (organizers only had bank_verified_at, which is unrelated to the public badge).
-- shops covers Restaurants & Lounges, Shops, Services and Churches listed as shop profiles.
ALTER TABLE shops ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE shops ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_shops_verified ON shops (is_verified) WHERE is_verified;
CREATE INDEX IF NOT EXISTS idx_organizers_verified ON organizers (is_verified) WHERE is_verified;
