-- Abandoned-cart reminders (opt-in only, one per order) and organiser tracking pixels (consent-gated on the web).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS reminder_opt_in BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS reminder_channel VARCHAR(16);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS reminded_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_orders_reminder_due ON orders (status, reminder_opt_in) WHERE reminder_opt_in AND reminded_at IS NULL;

CREATE TABLE IF NOT EXISTS event_pixels (
    event_id UUID PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
    meta_pixel_id VARCHAR(32),
    google_tag_id VARCHAR(32),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
