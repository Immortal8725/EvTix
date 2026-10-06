ALTER TABLE orders ADD COLUMN tracking_code VARCHAR(40);

ALTER TABLE organizers ADD COLUMN slug VARCHAR(120);
UPDATE organizers
SET slug = trim(both '-' from lower(regexp_replace(coalesce(business_name, 'organiser'), '[^a-zA-Z0-9]+', '-', 'g')))
        || '-' || substr(id::text, 1, 8)
WHERE slug IS NULL OR slug = '';
CREATE UNIQUE INDEX organizers_slug_idx ON organizers(slug);

ALTER TABLE memory_posts ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'approved';
ALTER TABLE memory_posts ADD COLUMN consent BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE memory_posts ADD COLUMN display_label VARCHAR(40);
ALTER TABLE memory_posts ADD COLUMN image_bytes BYTEA;
UPDATE memory_posts SET status = 'rejected', image_url = NULL WHERE image_url ILIKE 'http%';

CREATE TABLE ticket_transfers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ticket_id UUID REFERENCES tickets(id) NOT NULL,
  from_user_id UUID REFERENCES users(id) NOT NULL,
  token VARCHAR(64) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  claimed_by UUID,
  claimed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ticket_transfers_ticket ON ticket_transfers(ticket_id, status);

CREATE TABLE tracking_links (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organizer_id UUID NOT NULL,
  event_id UUID REFERENCES events(id) ON DELETE CASCADE NOT NULL,
  code VARCHAR(40) NOT NULL,
  label VARCHAR(120) NOT NULL,
  sales_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (event_id, code)
);

CREATE TABLE organizer_follows (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  organizer_id UUID REFERENCES organizers(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, organizer_id)
);

CREATE INDEX idx_organizer_follows_org ON organizer_follows(organizer_id);
