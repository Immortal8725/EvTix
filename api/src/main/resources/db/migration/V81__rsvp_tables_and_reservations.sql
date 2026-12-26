-- V81: Unified RSVP, Tables, Theme Compliance Grouping & Restaurant Table Reservations.

CREATE TABLE IF NOT EXISTS rsvp_gatherings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,
    host_user_id UUID NOT NULL,
    shop_id UUID NULL REFERENCES shops(id) ON DELETE SET NULL,
    kind TEXT NOT NULL DEFAULT 'PARTY' CHECK (kind IN ('PARTY', 'RESTAURANT')),
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    poster_url TEXT NULL,
    venue_name TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    event_date TIMESTAMPTZ NULL,
    theme_label TEXT NOT NULL DEFAULT '',
    visibility TEXT NOT NULL DEFAULT 'INVITE_ONLY' CHECK (visibility IN ('INVITE_ONLY', 'PUBLIC')),
    invite_code TEXT NOT NULL UNIQUE,
    max_capacity INT NULL CHECK (max_capacity IS NULL OR (max_capacity >= 1 AND max_capacity <= 10000)),
    seating_mode TEXT NOT NULL DEFAULT 'PICK_YOUR_OWN' CHECK (seating_mode IN ('PICK_YOUR_OWN', 'HOST_ASSIGNED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rsvp_tables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gathering_id UUID NOT NULL REFERENCES rsvp_gatherings(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    capacity INT NOT NULL DEFAULT 8 CHECK (capacity >= 1 AND capacity <= 200),
    off_theme_group BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rsvp_guests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gathering_id UUID NOT NULL REFERENCES rsvp_gatherings(id) ON DELETE CASCADE,
    user_id UUID NULL,
    guest_name TEXT NOT NULL,
    guest_handle TEXT NULL,
    rsvp_status TEXT NOT NULL DEFAULT 'GOING' CHECK (rsvp_status IN ('GOING', 'MAYBE', 'DECLINED', 'INVITED', 'WAITLIST')),
    complying_with_theme BOOLEAN NULL,
    party_size INT NOT NULL DEFAULT 1 CHECK (party_size >= 1 AND party_size <= 50),
    reservation_time TEXT NULL,
    table_id UUID NULL REFERENCES rsvp_tables(id) ON DELETE SET NULL,
    requested_table_id UUID NULL REFERENCES rsvp_tables(id) ON DELETE SET NULL,
    request_status TEXT NOT NULL DEFAULT 'NONE' CHECK (request_status IN ('NONE', 'PENDING', 'APPROVED', 'DECLINED')),
    note TEXT NOT NULL DEFAULT '',
    show_name_to_guests BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_rsvp_guests_gathering_user
    ON rsvp_guests (gathering_id, user_id)
    WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_rsvp_gatherings_host
    ON rsvp_gatherings (host_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rsvp_gatherings_shop
    ON rsvp_gatherings (shop_id)
    WHERE shop_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_rsvp_tables_gathering
    ON rsvp_tables (gathering_id, sort_order, created_at);

CREATE INDEX IF NOT EXISTS idx_rsvp_guests_gathering
    ON rsvp_guests (gathering_id, created_at DESC);
