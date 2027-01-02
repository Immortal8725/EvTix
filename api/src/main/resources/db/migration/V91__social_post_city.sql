-- V91: Social post city-level location (author profile city or tagged venue; no precise coordinates).
ALTER TABLE social_posts
  ADD COLUMN IF NOT EXISTS tagged_venue_id UUID REFERENCES venues(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS city_source VARCHAR(20);

-- Backfill existing blank post cities from linked event, linked shop, or author's profile city.
-- The joins live in a subquery: Postgres does not allow JOIN ... ON to reference the UPDATE target.
UPDATE social_posts p
SET city = COALESCE(src.event_city, src.shop_city, src.profile_city, ''),
    city_source = CASE
      WHEN src.event_city IS NOT NULL THEN 'event'
      WHEN src.shop_city IS NOT NULL THEN 'shop'
      WHEN src.profile_city IS NOT NULL THEN 'profile'
      ELSE p.city_source
    END
FROM (
  SELECT sp.id,
         NULLIF(TRIM(e.city), '') AS event_city,
         NULLIF(TRIM(s.city), '') AS shop_city,
         NULLIF(TRIM(u.city), '') AS profile_city
  FROM social_posts sp
  JOIN users u ON u.id = sp.author_user_id
  LEFT JOIN events e ON e.id = sp.linked_event_id
  LEFT JOIN shops s ON s.id = sp.shop_id
  WHERE sp.city IS NULL OR TRIM(sp.city) = ''
) src
WHERE src.id = p.id;

CREATE INDEX IF NOT EXISTS idx_social_posts_city_lower
  ON social_posts (LOWER(TRIM(city)))
  WHERE city IS NOT NULL AND TRIM(city) <> '';
