-- V49: organiser switch for the refund-cover add-on (on by default, organisers may turn it off per event).
ALTER TABLE events ADD COLUMN IF NOT EXISTS refund_cover_enabled BOOLEAN NOT NULL DEFAULT true;
