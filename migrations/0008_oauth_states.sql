-- One row per Google sign-in attempt. The state binds to the browser's proof
-- cookie, expires within 600s and is consumed (deleted) atomically at the
-- callback before any token exchange, so a second start never overwrites a
-- first attempt and a state cannot be replayed.
CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  browser_proof TEXT NOT NULL,
  return_to TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
