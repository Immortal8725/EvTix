-- Browse page filters: category, campus and map lookups stay on indexes as the catalogue grows.
CREATE INDEX IF NOT EXISTS idx_events_status_category_date ON events(status, category, start_date_time);
CREATE INDEX IF NOT EXISTS idx_events_status_campus ON events(status, campus);
CREATE INDEX IF NOT EXISTS idx_events_status_latlng ON events(status, lat, lng);
CREATE INDEX IF NOT EXISTS idx_ticket_types_event_price ON ticket_types(event_id, is_active, price);
