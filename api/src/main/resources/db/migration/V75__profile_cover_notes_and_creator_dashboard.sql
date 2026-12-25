-- Profile cover photo, 24-hour thought notes, at-a-glance hometown/work fields,
-- and supporting index for Messages notes strip & Creator Dashboard.

ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS cover_url TEXT,
  ADD COLUMN IF NOT EXISTS thought_note VARCHAR(60),
  ADD COLUMN IF NOT EXISTS thought_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS hometown VARCHAR(100),
  ADD COLUMN IF NOT EXISTS work_title VARCHAR(120);

CREATE INDEX IF NOT EXISTS idx_user_profiles_thought_updated
  ON user_profiles (thought_updated_at DESC)
  WHERE thought_note IS NOT NULL AND thought_note <> '';
