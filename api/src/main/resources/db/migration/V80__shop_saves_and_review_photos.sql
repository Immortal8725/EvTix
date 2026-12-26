-- Saved / bookmarked Services & Shops (personal shortlist) and optional photo on shop/service reviews.
-- V79 is reserved for a parallel branch; this migration only adds new objects and is safe to apply out of order.

CREATE TABLE IF NOT EXISTS shop_saves (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, shop_id)
);

CREATE INDEX IF NOT EXISTS idx_shop_saves_user_created ON shop_saves (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_saves_shop ON shop_saves (shop_id);

ALTER TABLE shop_ratings ADD COLUMN IF NOT EXISTS photo_url TEXT NULL;
