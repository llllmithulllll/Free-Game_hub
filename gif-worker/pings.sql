CREATE TABLE IF NOT EXISTS devices (token TEXT PRIMARY KEY, uid TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS device_user ON devices(uid);
CREATE TABLE IF NOT EXISTS deliveries (sender TEXT, recipient TEXT, event TEXT, PRIMARY KEY(sender,recipient));
