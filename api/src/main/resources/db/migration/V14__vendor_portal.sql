-- Vendor portal: richer vendor profiles, one live bid per vendor per brief, and bid edits.
ALTER TABLE service_vendors
  ADD COLUMN about TEXT,
  ADD COLUMN website VARCHAR(300),
  ADD COLUMN area VARCHAR(100),
  ADD COLUMN team_size INT,
  ADD COLUMN vat_number VARCHAR(10),
  ADD COLUMN updated_at TIMESTAMPTZ;

ALTER TABLE service_bids ADD COLUMN updated_at TIMESTAMPTZ;

-- Older data could hold duplicates; keep the newest live bid per vendor per brief.
UPDATE service_bids b SET status = 'withdrawn'
 WHERE status = 'submitted'
   AND EXISTS (SELECT 1 FROM service_bids o WHERE o.job_id = b.job_id AND o.vendor_id = b.vendor_id
                AND o.status IN ('submitted', 'awarded') AND o.created_at > b.created_at);

CREATE UNIQUE INDEX service_bids_one_live ON service_bids (job_id, vendor_id) WHERE status IN ('submitted', 'awarded');
CREATE INDEX service_bids_vendor ON service_bids (vendor_id);
CREATE INDEX service_jobs_organizer ON service_jobs (organizer_id);
