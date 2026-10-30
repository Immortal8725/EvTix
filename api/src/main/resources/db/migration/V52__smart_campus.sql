-- Society and organisation profiles: what kind of group it is, a logo and where to find them. Plus admins who help the lead.
ALTER TABLE campus_societies ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'society';
ALTER TABLE campus_societies ADD CONSTRAINT campus_societies_kind CHECK (kind IN ('society','church','organisation','sport'));
ALTER TABLE campus_societies ADD COLUMN IF NOT EXISTS logo_url VARCHAR(700);
ALTER TABLE campus_societies ADD COLUMN IF NOT EXISTS whatsapp_url VARCHAR(300);
ALTER TABLE campus_societies ADD COLUMN IF NOT EXISTS instagram VARCHAR(60);
ALTER TABLE campus_societies ADD COLUMN IF NOT EXISTS website VARCHAR(300);

ALTER TABLE society_members DROP CONSTRAINT society_members_role;
ALTER TABLE society_members ADD CONSTRAINT society_members_role CHECK (role IN ('lead','admin','member'));

-- Organiser assistant: what was asked and which engine answered, for support and cost tracking. No personal data.
CREATE TABLE assistant_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID NOT NULL REFERENCES organizers(id) ON DELETE CASCADE,
  event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  task VARCHAR(30) NOT NULL,
  engine VARCHAR(30) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_assistant_log_org ON assistant_log(organizer_id, created_at DESC);
