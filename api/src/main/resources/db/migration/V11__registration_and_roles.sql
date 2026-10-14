-- One number, many roles; one-time registration; passcode sign-in.
-- users.role stays the ACTIVE role (every existing check reads it).
-- users.roles is the comma-separated list of GRANTED roles. Everyone keeps buyer.
ALTER TABLE users ADD COLUMN roles TEXT;
UPDATE users SET roles = CASE WHEN role = 'buyer' THEN 'buyer' ELSE role || ',buyer' END;
ALTER TABLE users ALTER COLUMN roles SET NOT NULL;
ALTER TABLE users ALTER COLUMN roles SET DEFAULT 'buyer';

-- Registration: full name is permanently linked to the phone number once registered.
ALTER TABLE users ADD COLUMN registered_at TIMESTAMPTZ;
UPDATE users SET registered_at = COALESCE(created_at, NOW()) WHERE first_name IS NOT NULL AND first_name <> '';

-- ID or passport number, encrypted at rest (AES-GCM) per POPIA. Never returned in full.
ALTER TABLE users ADD COLUMN id_number_enc TEXT;
ALTER TABLE users ADD COLUMN id_number_hint VARCHAR(8);

-- 6-digit passcode (bcrypt hash), with lockout after repeated failures.
ALTER TABLE users ADD COLUMN passcode_hash TEXT;
ALTER TABLE users ADD COLUMN passcode_failures INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN passcode_locked_until TIMESTAMPTZ;

-- Roles other than buyer are granted only by a super admin. Users may ask for one.
CREATE TABLE role_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id),
  role VARCHAR(30) NOT NULL,
  note TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  decided_by UUID REFERENCES users(id),
  decision_note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);
CREATE INDEX idx_role_requests_status ON role_requests(status, created_at DESC);
CREATE UNIQUE INDEX uq_role_requests_pending ON role_requests(user_id, role) WHERE status = 'pending';
