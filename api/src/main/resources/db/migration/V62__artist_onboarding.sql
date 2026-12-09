-- Applications are private until a super admin approves a new public artist profile.
CREATE TABLE artist_onboarding_requests (
  id UUID PRIMARY KEY,
  owner_user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  bio TEXT,
  genres VARCHAR(255),
  proof_url VARCHAR(300) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  decided_by UUID REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX idx_artist_onboarding_pending ON artist_onboarding_requests (submitted_at)
  WHERE status = 'pending';
