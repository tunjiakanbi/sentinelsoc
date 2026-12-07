-- SentinelSOC schema. The API creates these tables itself on first use (server/store/postgres.ts);
-- this file is the same schema for reading or running by hand.

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  created_at timestamptz NOT NULL,
  last_generated_at timestamptz NOT NULL,
  generated_count integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS sessions_created_at_idx ON sessions (created_at);

CREATE TABLE IF NOT EXISTS alerts (
  session_id text NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  id text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('Critical', 'High', 'Medium', 'Low')),
  title text NOT NULL,
  summary text NOT NULL,
  mitre_tactic text NOT NULL,
  affected_asset text NOT NULL,
  created_at timestamptz NOT NULL,
  entities jsonb NOT NULL,
  kql_query text NOT NULL,
  assigned_to text,
  assigned_at timestamptz,
  contained_at timestamptz,
  PRIMARY KEY (session_id, id)
);

CREATE TABLE IF NOT EXISTS alert_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id text NOT NULL,
  alert_id text NOT NULL,
  type text NOT NULL CHECK (type IN ('created', 'assigned', 'unassigned', 'contained')),
  actor text NOT NULL,
  at timestamptz NOT NULL,
  FOREIGN KEY (session_id, alert_id) REFERENCES alerts (session_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS alert_events_alert_idx ON alert_events (session_id, alert_id);
