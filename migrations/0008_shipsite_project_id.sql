-- Events carry the deployment's fixed Shipsite project id (the Worker var
-- SHIPSITE_PROJECT_ID), so one D1 database can never be read as another
-- site's measurement. Nullable: rows written before this column existed keep
-- NULL — they are not backfilled, their origin is not proven server-side.
ALTER TABLE shipsite_events ADD COLUMN shipsite_project_id TEXT;
