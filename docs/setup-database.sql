-- ===== migrations/0001_init.sql =====
CREATE TABLE users (id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('customer','trainer','admin')), name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, pass_hash TEXT NOT NULL, pass_salt TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
CREATE TABLE trainers (id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id), bio TEXT NOT NULL, expertise TEXT NOT NULL, areas TEXT NOT NULL, mode TEXT NOT NULL, available INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1, gyms TEXT NOT NULL DEFAULT '[]', prices TEXT NOT NULL, weekly TEXT NOT NULL DEFAULT '[1,2,3,4,5,6]', start_hour INTEGER NOT NULL DEFAULT 7, end_hour INTEGER NOT NULL DEFAULT 20, blocked TEXT NOT NULL DEFAULT '[]', photo TEXT NOT NULL DEFAULT '', gallery TEXT NOT NULL DEFAULT '[]');
CREATE TABLE bookings (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, customer_id TEXT NOT NULL REFERENCES users(id), trainer_id TEXT NOT NULL REFERENCES trainers(id), pkg TEXT NOT NULL, priority INTEGER NOT NULL, date TEXT NOT NULL, start_min INTEGER NOT NULL, end_min INTEGER NOT NULL, location TEXT NOT NULL, base INTEGER NOT NULL, surcharge INTEGER NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL, pay_status TEXT NOT NULL, created_at INTEGER NOT NULL, deadline INTEGER NOT NULL, proof TEXT, proof_img TEXT, note TEXT);
CREATE INDEX idx_bookings_slot ON bookings(trainer_id, date, status);
CREATE INDEX idx_bookings_customer ON bookings(customer_id);
CREATE INDEX idx_bookings_deadline ON bookings(status, deadline);
CREATE TABLE notifications (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), event TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX idx_notif_user ON notifications(user_id, created_at);

-- ===== migrations/0002_settings.sql =====
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- ===== migrations/0003_login_attempts.sql =====
CREATE TABLE login_attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL);

-- ===== migrations/0004_telegram.sql =====
ALTER TABLE users ADD COLUMN telegram_chat_id TEXT;
ALTER TABLE notifications ADD COLUMN tg_state INTEGER NOT NULL DEFAULT 0;
ALTER TABLE notifications ADD COLUMN tg_tries INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_notif_tg ON notifications(tg_state, created_at);
CREATE TABLE telegram_links (code TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);

