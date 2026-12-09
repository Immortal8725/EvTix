-- Existing embeds and uploads retain their source kinds. Updates are text only.
ALTER TABLE wall_posts DROP CONSTRAINT wall_posts_source_check;
ALTER TABLE wall_posts ADD CONSTRAINT wall_posts_source_check
  CHECK (source IN ('youtube', 'tiktok', 'instagram', 'upload', 'update'));
