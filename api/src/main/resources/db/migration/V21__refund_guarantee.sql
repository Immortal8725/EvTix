-- Refund guarantee for cancelled / postponed events, and buyer-visible refund status.
ALTER TABLE events ADD COLUMN cancelled_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN cancel_reason TEXT;
ALTER TABLE events ADD COLUMN postponed_from TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN postponed_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN refund_window_until TIMESTAMPTZ;
ALTER TABLE refunds ADD COLUMN kind VARCHAR(30) NOT NULL DEFAULT 'request';
ALTER TABLE refunds ADD COLUMN credit_amount NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE refunds ADD COLUMN expected_by TIMESTAMPTZ;
ALTER TABLE refunds ADD COLUMN paid_at TIMESTAMPTZ;
ALTER TABLE refunds ADD COLUMN reference VARCHAR(80);
CREATE INDEX IF NOT EXISTS idx_refunds_status ON refunds(status);
