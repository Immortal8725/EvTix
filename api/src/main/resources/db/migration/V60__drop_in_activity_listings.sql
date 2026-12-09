-- A directory listing without registration, checkout or an external ticket seller.
ALTER TABLE events DROP CONSTRAINT events_listing_type_chk;
ALTER TABLE events ADD CONSTRAINT events_listing_type_chk CHECK (listing_type IN ('azantix', 'external', 'drop_in'));
