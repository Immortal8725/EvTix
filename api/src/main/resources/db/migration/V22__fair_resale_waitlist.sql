-- Face-value resale by default (organiser may allow up to 10% over face) and waiting-list first dibs on resale tickets.
ALTER TABLE events ADD COLUMN resale_max_markup_pct NUMERIC(5,2) NOT NULL DEFAULT 0;
ALTER TABLE resale_listings ADD COLUMN reserved_for UUID;
ALTER TABLE resale_listings ADD COLUMN reserved_until TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_waitlist_type_status ON waitlist(ticket_type_id, status);
