ALTER TABLE users ADD COLUMN telegram_chat_id TEXT;
ALTER TABLE notifications ADD COLUMN tg_state INTEGER NOT NULL DEFAULT 0;
ALTER TABLE notifications ADD COLUMN tg_tries INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_notif_tg ON notifications(tg_state, created_at);
CREATE TABLE telegram_links (code TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
