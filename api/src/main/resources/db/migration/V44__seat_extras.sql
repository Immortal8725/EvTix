-- Seat booking extras: per-seat painted prices, organiser holds and blocked seats, wheelchair and companion seats.
-- Seat status gains 'reserved' (organiser hold, e.g. sponsors) and 'blocked' (broken or not for sale). Neither can be bought.
ALTER TABLE seats ADD COLUMN IF NOT EXISTS price_override NUMERIC(12,2);
ALTER TABLE seats ADD COLUMN IF NOT EXISTS tag VARCHAR(16);
ALTER TABLE seats ADD COLUMN IF NOT EXISTS hold_note VARCHAR(80);
ALTER TABLE seats DROP CONSTRAINT IF EXISTS seats_price_override_check;
ALTER TABLE seats ADD CONSTRAINT seats_price_override_check CHECK (price_override IS NULL OR price_override >= 0);
ALTER TABLE seats DROP CONSTRAINT IF EXISTS seats_tag_check;
ALTER TABLE seats ADD CONSTRAINT seats_tag_check CHECK (tag IS NULL OR tag IN ('wheelchair', 'companion'));
