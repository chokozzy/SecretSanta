PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS exchanges (
  request_hash TEXT PRIMARY KEY,
  admin_hash TEXT UNIQUE NOT NULL,
  record TEXT NOT NULL CHECK (json_valid(record))
);
CREATE TABLE IF NOT EXISTS deliveries (
  exchange_hash TEXT NOT NULL REFERENCES exchanges(admin_hash),
  participant_index INTEGER NOT NULL CHECK (participant_index >= 0),
  sent INTEGER NOT NULL DEFAULT 0 CHECK (sent IN (0, 1)),
  PRIMARY KEY (exchange_hash, participant_index)
);
