-- Cyberforge Pay merchant webhook events already processed, so a retried delivery is not applied twice.
CREATE TABLE IF NOT EXISTS cyberforge_webhook_events (
    event_id text PRIMARY KEY,
    event_type text NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now()
);
