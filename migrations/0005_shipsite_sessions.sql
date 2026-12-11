-- Sessions signed in with Google. The shipsite_session cookie carries a random
-- token; only its SHA-256 hex is stored, so a database leak grants nothing.
-- QA signs test buyers in on the preview by inserting a row here and sending
-- the matching shipsite_session cookie.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_sub ON shipsite_sessions(user_sub);

-- Every payment webhook event exactly once (dedup key) with the USD amount
-- the owner's revenue is counted from.
CREATE TABLE IF NOT EXISTS shipsite_webhook_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL,
  event_key TEXT NOT NULL UNIQUE,
  payload TEXT NOT NULL,
  amount_usd REAL,
  received_at TEXT NOT NULL DEFAULT (datetime('now'))
);
