-- Phoneless access: SMS door codes, printable single-use tickets, named guests, box office.
-- Door codes and print tokens are stored only as HMAC hashes; the plain code exists only on the SMS or paper.
ALTER TABLE tickets ADD COLUMN door_code_hash VARCHAR(64);
ALTER TABLE tickets ADD COLUMN door_code_hint VARCHAR(4);
ALTER TABLE tickets ADD COLUMN door_code_used_at TIMESTAMPTZ;
ALTER TABLE tickets ADD COLUMN print_nonce VARCHAR(32);
ALTER TABLE tickets ADD COLUMN print_used_at TIMESTAMPTZ;
-- Named guest (bought for someone else). POPIA: only the last 4 digits of an ID are kept, plus a keyed hash for exact match.
ALTER TABLE tickets ADD COLUMN guest_name VARCHAR(120);
ALTER TABLE tickets ADD COLUMN guest_id_last4 VARCHAR(4);
ALTER TABLE tickets ADD COLUMN guest_id_hash VARCHAR(64);
-- Only when the buyer typed the full ID: salted keyed hash, so a scanned ID card can be matched without storing the number.
ALTER TABLE tickets ADD COLUMN guest_id_full_hash VARCHAR(64);
ALTER TABLE tickets ADD COLUMN guest_id_salt VARCHAR(32);
ALTER TABLE tickets ADD COLUMN guest_phone VARCHAR(20);
-- The ticket seed when the code or print was issued. A transfer or resale rotates qr_seed, which kills both at once.
ALTER TABLE tickets ADD COLUMN phoneless_seed VARCHAR(64);
CREATE UNIQUE INDEX idx_tickets_door_code ON tickets(event_id, door_code_hash) WHERE door_code_hash IS NOT NULL;
CREATE INDEX idx_tickets_guest_name ON tickets(event_id, lower(guest_name)) WHERE guest_name IS NOT NULL;

CREATE TABLE phoneless_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL,
    ticket_id UUID,
    staff_id UUID,
    actor_user_id UUID,
    action VARCHAR(40) NOT NULL,   -- sms_sent | code_checkin | code_rejected | print_checkin | print_rejected | id_checkin | guest_named | pdf_downloaded
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_phoneless_audit_event ON phoneless_audit(event_id, created_at DESC);
