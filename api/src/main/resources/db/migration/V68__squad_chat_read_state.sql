-- Azantix chat ticks: track when each squad member last opened the squad chat, so outgoing squad
-- messages can show delivered (two muted ticks) until every other member has seen them (two gold ticks).
ALTER TABLE squad_members ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ;
