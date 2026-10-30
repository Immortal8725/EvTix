-- Live door view, crew performance, Gate device status, export audit (POPIA) and data retention.
CREATE TABLE IF NOT EXISTS gate_devices (
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  device_id VARCHAR(64) NOT NULL,
  staff_id UUID,
  gate VARCHAR(100),
  queued INTEGER NOT NULL DEFAULT 0,
  app_version VARCHAR(20),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_synced_at TIMESTAMPTZ,
  PRIMARY KEY (event_id, device_id)
);

CREATE TABLE IF NOT EXISTS export_audit (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id),
  organizer_id UUID REFERENCES organizers(id),
  event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  kind VARCHAR(20) NOT NULL,
  row_count INTEGER NOT NULL DEFAULT 0,
  ip VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_export_audit_org ON export_audit(organizer_id, created_at DESC);

-- How long scan logs and Gate device records are kept after an event ends. Export audit rows are kept.
ALTER TABLE organizers ADD COLUMN IF NOT EXISTS data_retention_days INTEGER NOT NULL DEFAULT 365;

CREATE INDEX IF NOT EXISTS idx_scan_logs_event_staff ON scan_logs(event_id, staff_id, scanned_at);
