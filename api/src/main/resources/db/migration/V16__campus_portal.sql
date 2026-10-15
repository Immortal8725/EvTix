-- Campus portal: student societies (approved by admins) and campus ambassadors (role granted by a super admin).
CREATE TABLE campus_ambassadors (
  user_id UUID PRIMARY KEY REFERENCES users(id),
  campus VARCHAR(80) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  assigned_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT campus_ambassadors_status CHECK (status IN ('active','paused'))
);
CREATE INDEX idx_campus_ambassadors_campus ON campus_ambassadors(campus);

CREATE TABLE campus_societies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campus VARCHAR(80) NOT NULL,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  about VARCHAR(500),
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  reason VARCHAR(300),
  lead_id UUID NOT NULL REFERENCES users(id),
  endorsed_by UUID REFERENCES users(id),
  endorsed_at TIMESTAMPTZ,
  decided_by UUID REFERENCES users(id),
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT campus_societies_status CHECK (status IN ('pending','approved','rejected','suspended'))
);
CREATE UNIQUE INDEX uq_campus_societies_name ON campus_societies(campus, lower(name)) WHERE status IN ('pending','approved','suspended');
CREATE INDEX idx_campus_societies_campus ON campus_societies(campus, status);

CREATE TABLE society_members (
  society_id UUID NOT NULL REFERENCES campus_societies(id),
  user_id UUID NOT NULL REFERENCES users(id),
  role VARCHAR(20) NOT NULL DEFAULT 'member',
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (society_id, user_id),
  CONSTRAINT society_members_role CHECK (role IN ('lead','member'))
);
CREATE INDEX idx_society_members_user ON society_members(user_id);

ALTER TABLE events ADD COLUMN society_id UUID REFERENCES campus_societies(id);
CREATE INDEX idx_events_society ON events(society_id) WHERE society_id IS NOT NULL;
