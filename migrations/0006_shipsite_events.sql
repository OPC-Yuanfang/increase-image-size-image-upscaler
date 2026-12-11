-- Browser-reported measurement events (POST /api/_site/events).
-- The Worker's own commerce events (purchase, refund, checkout_started,
-- checkout_completed) go here too, with ids prefixed evs_; rows from the
-- browser route use evt_.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '',
  props TEXT,
  sid TEXT,
  probe INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_name_time ON shipsite_events(name, created_at);
