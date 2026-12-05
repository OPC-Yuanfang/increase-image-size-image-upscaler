-- Commerce: entitlements written by the payment webhook.
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,              -- provider subscription id
  user_id TEXT NOT NULL REFERENCES users(id),
  tier_id TEXT NOT NULL,            -- 'pro' (monthly/yearly share one tier)
  status TEXT NOT NULL,             -- active | canceled | past_due | incomplete
  period_end TEXT,
  provider TEXT,
  amount_usd REAL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id, status);
