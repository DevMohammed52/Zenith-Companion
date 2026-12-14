CREATE TABLE IF NOT EXISTS usage_visitor_aliases (
  raw_visitor_fingerprint TEXT PRIMARY KEY,
  canonical_visitor_fingerprint TEXT NOT NULL,
  linked_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_usage_visitor_aliases_canonical
  ON usage_visitor_aliases (canonical_visitor_fingerprint);

CREATE INDEX IF NOT EXISTS idx_usage_visitors_engaged_last_seen
  ON usage_visitors (total_pageviews, total_events, last_seen_at);
