CREATE TABLE IF NOT EXISTS seasonal_event_stats (
  event_id TEXT PRIMARY KEY,
  total_unwraps INTEGER NOT NULL DEFAULT 0,
  total_finishers INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS seasonal_event_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL,
  visitor_fingerprint TEXT NOT NULL,
  collector_number INTEGER NOT NULL,
  character_label TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(event_id, visitor_fingerprint),
  UNIQUE(event_id, collector_number)
);

CREATE INDEX IF NOT EXISTS idx_seasonal_claims_event
  ON seasonal_event_claims (event_id, collector_number DESC);
