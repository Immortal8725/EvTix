-- Transport: organiser shuttles, lift sharing and the ride-home reminder.

CREATE TABLE shuttle_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  pickup_point VARCHAR(200) NOT NULL,
  pickup_area VARCHAR(120) NOT NULL DEFAULT '',
  depart_at TIMESTAMPTZ NOT NULL,
  return_at TIMESTAMPTZ,
  seats INT NOT NULL CHECK (seats > 0 AND seats <= 500),
  price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX shuttle_routes_event ON shuttle_routes(event_id);

-- A seat booking rides on a ticket order: added while held, counted once paid, freed when the order expires.
CREATE TABLE shuttle_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id UUID NOT NULL REFERENCES shuttle_routes(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  seats INT NOT NULL CHECK (seats > 0 AND seats <= 10),
  amount NUMERIC(10,2) NOT NULL,
  boarded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id)
);
CREATE INDEX shuttle_bookings_route ON shuttle_bookings(route_id);

-- Lift sharing. Phone numbers are never stored here; they come from users only after both sides accept.
CREATE TABLE lift_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(10) NOT NULL CHECK (kind IN ('driver','rider')),
  area VARCHAR(120) NOT NULL,
  seats INT NOT NULL DEFAULT 1 CHECK (seats BETWEEN 1 AND 8),
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);
CREATE INDEX lift_offers_match ON lift_offers(event_id, lower(area));

CREATE TABLE lift_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_offer UUID NOT NULL REFERENCES lift_offers(id) ON DELETE CASCADE,
  to_offer UUID NOT NULL REFERENCES lift_offers(id) ON DELETE CASCADE,
  status VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (from_offer, to_offer)
);

CREATE TABLE lift_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID NOT NULL REFERENCES lift_offers(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason VARCHAR(500) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (offer_id, reporter_id)
);

ALTER TABLE events ADD COLUMN ride_home_reminder BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE ride_home_sent (
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id)
);
