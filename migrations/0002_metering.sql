-- Metering: monthly cloud-generation counters (Free = 0, Pro = 120/month).
CREATE TABLE IF NOT EXISTS usage_counters (
  user_id TEXT NOT NULL,
  period TEXT NOT NULL,             -- 'YYYY-MM'
  used INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, period)
);
