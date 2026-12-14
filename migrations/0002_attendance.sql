CREATE TABLE IF NOT EXISTS attendance (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS challenges (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_attendance_staff ON attendance(json_extract(data,'$.staffId'));
CREATE INDEX IF NOT EXISTS idx_passkeys_staff ON passkeys(json_extract(data,'$.staffId'));
