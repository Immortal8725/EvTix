ALTER TABLE users ADD COLUMN city VARCHAR(100);
ALTER TABLE users ADD COLUMN affiliations VARCHAR(200);
ALTER TABLE users ADD COLUMN whatsapp_opt_in BOOLEAN DEFAULT false;

ALTER TABLE events ADD COLUMN activity VARCHAR(40);

CREATE TABLE campus_codes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) NOT NULL,
  email VARCHAR(255) NOT NULL,
  code_hash VARCHAR(255) NOT NULL,
  attempts INTEGER DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  used BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_campus_codes_user ON campus_codes(user_id, created_at DESC);
