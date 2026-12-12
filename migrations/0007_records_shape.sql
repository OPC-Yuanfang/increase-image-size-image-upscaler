-- The site's own records are measured by their contract shape:
--   shipsite_events: id evt_<16 hex>, name, path, props, occurred_at, sid.
--   shipsite_contact_messages: id msg_<16 hex>, path, payload JSON
--   (name, email, message), created_at.
ALTER TABLE shipsite_events ADD COLUMN occurred_at TEXT;

CREATE TABLE shipsite_contact_messages_new (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  name TEXT,
  email TEXT,
  message TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO shipsite_contact_messages_new (id, name, email, message, ip, user_agent, created_at, received_at)
  SELECT 'msg_legacy_' || printf('%032x', id), NULL, email, message, ip, user_agent, received_at, received_at
  FROM shipsite_contact_messages;
DROP TABLE shipsite_contact_messages;
ALTER TABLE shipsite_contact_messages_new RENAME TO shipsite_contact_messages;
