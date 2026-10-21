-- Scheduled big on-sale waiting room, demand forecast flags, pre-warm/scale bookkeeping.
ALTER TABLE events ADD COLUMN big_onsale BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE events ADD COLUMN onsale_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN room_opens_minutes INT NOT NULL DEFAULT 20;
ALTER TABLE events ADD COLUMN admit_per_minute INT NOT NULL DEFAULT 300;
ALTER TABLE events ADD COLUMN hot_score NUMERIC(8,2);
ALTER TABLE events ADD COLUMN hot_flagged_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN prewarmed_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN scaled_up_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN scaled_down_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN page_views BIGINT NOT NULL DEFAULT 0;
ALTER TABLE drop_queue_entries ADD COLUMN early BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_dropq_event_status_pos ON drop_queue_entries(event_id, status, position);
CREATE TABLE ops_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind VARCHAR(40) NOT NULL,
    level VARCHAR(10) NOT NULL,      -- warn | critical
    message TEXT NOT NULL,
    value NUMERIC(14,2),
    threshold NUMERIC(14,2),
    event_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ops_alerts_created ON ops_alerts(created_at DESC);
