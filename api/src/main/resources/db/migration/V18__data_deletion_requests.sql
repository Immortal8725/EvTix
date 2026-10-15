-- POPIA s24 requests to delete personal information. A super admin processes each one. Financial records
-- (orders, payments, payouts, invoices) are kept for SARS/FICA retention but no longer name the person.
CREATE TABLE data_deletion_requests (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id),
  reason TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  processed_by UUID,
  note TEXT
);
CREATE INDEX idx_deletion_requests_status ON data_deletion_requests(status, requested_at);
CREATE UNIQUE INDEX uq_deletion_request_pending ON data_deletion_requests(user_id) WHERE status = 'pending';
