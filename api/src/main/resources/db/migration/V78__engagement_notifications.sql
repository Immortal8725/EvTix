-- Engagement notifications: likes, reactions, Going and comments/replies on posts, events and Stories
-- notify the content owner in their in-app Notifications feed.
-- notification_logs.template is open VARCHAR(100) (no CHECK), so new "engage_*" templates need no constraint change.

ALTER TABLE notification_logs
  ADD COLUMN IF NOT EXISTS link VARCHAR(400),
  ADD COLUMN IF NOT EXISTS actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dedupe_key VARCHAR(240),
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

-- Everything that existed before this feature counts as already seen, so the unread badge starts clean.
UPDATE notification_logs SET read_at = COALESCE(sent_at, NOW()) WHERE read_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_notification_logs_dedupe
  ON notification_logs (user_id, dedupe_key, sent_at DESC)
  WHERE dedupe_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notification_logs_unread
  ON notification_logs (user_id)
  WHERE read_at IS NULL AND channel = 'inapp';
