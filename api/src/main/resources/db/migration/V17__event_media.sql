-- Real image storage: banners, the official post-event gallery, and crew portfolio uploads.
-- Images are re-encoded on the server (EXIF/GPS stripped) and stored in Supabase Storage when configured.
-- media_blobs is the fallback store (Postgres, not Render's ephemeral disk) used when no Supabase keys are set.
CREATE TABLE IF NOT EXISTS media_blobs (
  storage_key VARCHAR(200) PRIMARY KEY,
  content_type VARCHAR(40) NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS media_objects (
  id UUID PRIMARY KEY,
  purpose VARCHAR(20) NOT NULL,
  owner_user_id UUID NOT NULL REFERENCES users(id),
  store VARCHAR(20) NOT NULL,
  storage_key VARCHAR(200) NOT NULL,
  thumb_key VARCHAR(200) NOT NULL,
  width INTEGER,
  height INTEGER,
  bytes INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_media_owner ON media_objects(owner_user_id, purpose);

CREATE TABLE IF NOT EXISTS event_photos (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_objects(id),
  uploaded_by UUID NOT NULL REFERENCES users(id),
  uploader_label VARCHAR(80),
  caption VARCHAR(160),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_event_photos_event ON event_photos(event_id, created_at DESC);
