-- Split pay deadline: unpaid seats go to the buyer's circle for a short window, then back on sale.
ALTER TABLE group_booking_members ADD COLUMN IF NOT EXISTS circle_offer_until TIMESTAMPTZ;
ALTER TABLE group_booking_members ADD COLUMN IF NOT EXISTS released_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_group_bookings_status_deadline ON group_bookings (status, payment_deadline);
