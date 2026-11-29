-- External listings: events whose tickets are sold by the organiser elsewhere (Ticketpro, Quicket, a club's own site).
-- Azantix only shows them and links out; there is no Azantix checkout for these events.
ALTER TABLE events ADD COLUMN listing_type VARCHAR(16) NOT NULL DEFAULT 'azantix';
ALTER TABLE events ADD COLUMN external_ticket_url VARCHAR(500);
ALTER TABLE events ADD COLUMN external_ticket_label VARCHAR(80);
ALTER TABLE events ADD COLUMN external_source_note VARCHAR(300);
ALTER TABLE events ADD CONSTRAINT events_listing_type_chk CHECK (listing_type IN ('azantix', 'external'));
ALTER TABLE events ADD CONSTRAINT events_external_url_chk
  CHECK (listing_type <> 'external' OR (external_ticket_url IS NOT NULL AND external_ticket_url LIKE 'https://%'));
