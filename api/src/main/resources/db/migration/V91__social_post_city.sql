-- V91: Social post city-level location (author profile city or tagged venue; no precise coordinates).
ALTER TABLE social_posts
  ADD COLUMN IF NOT EXISTS tagged_venue_id UUID REFERENCES venues(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS city_source VARCHAR(20);

-- Backfill existing blank post cities from linked event, linked shop, or author's profile city.
UPDATE social_posts p
SET city = COALESCE(
      NULLIF(TRIM(e.city), ''),
      NULLIF(TRIM(s.city), ''),
      NULLIF(TRIM(u.city), ''),
      ''
    ),
    city_source = CASE
      WHEN NULLIF(TRIM(e.city), '') IS NOT NULL THEN 'event'
      WHEN NULLIF(TRIM(s.city), '') IS NOT NULL THEN 'shop'
      WHEN NULLIF(TRIM(u.city), '') IS NOT NULL THEN 'profile'
      ELSE p.city_source
    END
FROM users u
LEFT JOIN events e ON e.id = p.linked_event_id
LEFT JOIN shops s ON s.id = p.shop_id
WHERE u.id = p.author_user_id
  AND (p.city IS NULL OR TRIM(p.city) = '');

CREATE INDEX IF NOT EXISTS idx_social_posts_city_lower
  ON social_posts (LOWER(TRIM(city)))
  WHERE city IS NOT NULL AND TRIM(city) <> '';
