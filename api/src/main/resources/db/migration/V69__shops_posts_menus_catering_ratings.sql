-- Phase 1: Shops, Services, Catering capacity & turnaround, Menu/Service items with add-ons, Ratings, and Universal Social Posts

CREATE TABLE shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  shop_type VARCHAR(24) NOT NULL CHECK (shop_type IN ('FOOD_MENU', 'CATERING', 'SERVICES', 'PRODUCTS')),
  bio TEXT NOT NULL DEFAULT '',
  logo_url TEXT,
  cover_url TEXT,
  city VARCHAR(80) NOT NULL DEFAULT '',
  service_areas TEXT NOT NULL DEFAULT '',
  whatsapp_or_phone VARCHAR(40),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  min_guests INT CHECK (min_guests IS NULL OR min_guests >= 1),
  max_guests INT CHECK (max_guests IS NULL OR max_guests >= 1),
  lead_time_hours INT CHECK (lead_time_hours IS NULL OR lead_time_hours >= 1),
  urgent_available BOOLEAN NOT NULL DEFAULT FALSE,
  urgent_max_guests INT CHECK (urgent_max_guests IS NULL OR urgent_max_guests >= 1),
  urgent_lead_time_hours INT CHECK (urgent_lead_time_hours IS NULL OR urgent_lead_time_hours >= 1),
  rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 0.00,
  rating_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_shops_owner ON shops (owner_user_id);
CREATE INDEX idx_shops_browse ON shops (active, shop_type, rating_avg DESC, rating_count DESC);
CREATE INDEX idx_shops_urgent ON shops (active, urgent_available, urgent_lead_time_hours, urgent_max_guests);

CREATE TABLE shop_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  category VARCHAR(60) NOT NULL DEFAULT 'General',
  name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_cents INT NOT NULL CHECK (price_cents >= 0),
  pricing_unit VARCHAR(24) NOT NULL DEFAULT 'PER_ITEM'
    CHECK (pricing_unit IN ('PER_ITEM', 'PER_PERSON', 'PER_PLATTER', 'PER_SESSION', 'STARTING_FROM')),
  duration_minutes INT CHECK (duration_minutes IS NULL OR duration_minutes >= 1),
  photo_url TEXT,
  addons_json TEXT NOT NULL DEFAULT '[]',
  available BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_shop_items_shop ON shop_items (shop_id, sort_order, created_at);

CREATE TABLE shop_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stars INT NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  on_time_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (shop_id, user_id)
);

CREATE INDEX idx_shop_ratings_shop ON shop_ratings (shop_id, created_at DESC);

CREATE TABLE social_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_role_badge VARCHAR(24) NOT NULL DEFAULT 'MEMBER'
    CHECK (author_role_badge IN ('SHOP', 'CATERING', 'SERVICES', 'ORGANIZER', 'MEMBER')),
  shop_id UUID REFERENCES shops(id) ON DELETE SET NULL,
  caption TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  city VARCHAR(80) NOT NULL DEFAULT '',
  like_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_social_posts_feed ON social_posts (created_at DESC);
CREATE INDEX idx_social_posts_shop ON social_posts (shop_id, created_at DESC);
CREATE INDEX idx_social_posts_author ON social_posts (author_user_id, created_at DESC);

CREATE TABLE social_post_likes (
  post_id UUID NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);
