-- Cloud upscale jobs (Pro, Replicate Real-ESRGAN).
CREATE TABLE IF NOT EXISTS cloud_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL,             -- queued | running | done | error
  input_r2_key TEXT,
  output_r2_key TEXT,
  scale INTEGER,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cloud_jobs_user ON cloud_jobs(user_id, created_at);
