-- Time-limited sales on a ticket type. The normal price is never overwritten: the sale price is
-- worked out at checkout from these fields, so it switches back on its own when the sale ends.
ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS sale_type VARCHAR(10);
ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS sale_value NUMERIC(12,2);
ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS sale_starts_at TIMESTAMPTZ;
ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS sale_ends_at TIMESTAMPTZ;
ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS sale_cap INTEGER;
ALTER TABLE ticket_types ADD COLUMN IF NOT EXISTS sale_used INTEGER NOT NULL DEFAULT 0;

-- What the buyer saved, and which discount won ("sale" or "promo"; the bigger one wins).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS sale_savings NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_source VARCHAR(10);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS sale_quantity INTEGER NOT NULL DEFAULT 0;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS full_unit_price NUMERIC(12,2);

-- One sale message per event per week.
ALTER TABLE events ADD COLUMN IF NOT EXISTS sale_notified_at TIMESTAMPTZ;
