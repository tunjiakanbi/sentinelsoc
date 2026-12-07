import type { AlertDetail, AlertEvent, SecurityAlert, Severity } from '../../shared/alert.js';
import type { AlertChanges, NewEvent, SessionState, Store } from './types.js';

/** Runs one parameterised statement and returns its rows. Neon's `sql.query` fits this shape. */
export type QueryFn = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;

/**
 * The schema, created on first use. Each statement is sent on its own because Neon's HTTP
 * driver runs one statement per request. See db/schema.sql for the same schema in one file.
 */
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sessions (
    id text PRIMARY KEY,
    created_at timestamptz NOT NULL,
    last_generated_at timestamptz NOT NULL,
    generated_count integer NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS sessions_created_at_idx ON sessions (created_at)`,
  `CREATE TABLE IF NOT EXISTS alerts (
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
  )`,
  `CREATE TABLE IF NOT EXISTS alert_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_id text NOT NULL,
    alert_id text NOT NULL,
    type text NOT NULL CHECK (type IN ('created', 'assigned', 'unassigned', 'contained')),
    actor text NOT NULL,
    at timestamptz NOT NULL,
    FOREIGN KEY (session_id, alert_id) REFERENCES alerts (session_id, id) ON DELETE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS alert_events_alert_idx ON alert_events (session_id, alert_id)`,
];

const ALERT_RECORD = `(
  id text, severity text, title text, summary text, "mitreTactic" text, "affectedAsset" text,
  "createdAt" timestamptz, entities jsonb, "kqlQuery" text,
  "assignedTo" text, "assignedAt" timestamptz, "containedAt" timestamptz
)`;

const EVENT_RECORD = `("alertId" text, type text, actor text, at timestamptz)`;

/** Insert CTEs for alerts and events, read from JSON parameters. `owner` names the session ID source. */
const insertAlertsAndEvents = (owner: string, alertsParam: string, eventsParam: string) => `
  a AS (
    INSERT INTO alerts (session_id, id, severity, title, summary, mitre_tactic, affected_asset,
                        created_at, entities, kql_query, assigned_to, assigned_at, contained_at)
    SELECT ${owner}, r.id, r.severity, r.title, r.summary, r."mitreTactic", r."affectedAsset",
           r."createdAt", r.entities, r."kqlQuery", r."assignedTo", r."assignedAt", r."containedAt"
    FROM ${owner === 's.id' ? 's, ' : ''}jsonb_to_recordset(${alertsParam}::jsonb) AS r${ALERT_RECORD}
    ON CONFLICT DO NOTHING
    RETURNING id
  ),
  e AS (
    INSERT INTO alert_events (session_id, alert_id, type, actor, at)
    SELECT ${owner}, r."alertId", r.type, r.actor, r.at
    FROM ${owner === 's.id' ? 's, ' : ''}jsonb_to_recordset(${eventsParam}::jsonb) AS r${EVENT_RECORD}
  )`;

const iso = (value: unknown): string => (value instanceof Date ? value : new Date(String(value))).toISOString();
const isoOrNull = (value: unknown) => (value === null || value === undefined ? null : iso(value));

function toAlert(row: Record<string, unknown>): SecurityAlert {
  const entities = typeof row.entities === 'string' ? JSON.parse(row.entities) : row.entities;
  return {
    id: String(row.id),
    severity: row.severity as Severity,
    title: String(row.title),
    summary: String(row.summary),
    mitreTactic: String(row.mitre_tactic),
    affectedAsset: String(row.affected_asset),
    createdAt: iso(row.created_at),
    entities: entities as SecurityAlert['entities'],
    kqlQuery: String(row.kql_query),
    assignedTo: (row.assigned_to as string | null) ?? null,
    assignedAt: isoOrNull(row.assigned_at),
    containedAt: isoOrNull(row.contained_at),
  };
}

const ALERT_COLUMNS = `id, severity, title, summary, mitre_tactic, affected_asset, created_at,
  entities, kql_query, assigned_to, assigned_at, contained_at`;

/** Column names for the fields an update may change. Nothing else can be written. */
const UPDATABLE: Record<keyof AlertChanges, string> = {
  assignedTo: 'assigned_to',
  assignedAt: 'assigned_at',
  containedAt: 'contained_at',
};

export class PostgresStore implements Store {
  readonly kind = 'postgres' as const;
  private ready: Promise<void> | null = null;
  private readonly query: QueryFn;

  constructor(query: QueryFn) {
    this.query = query;
  }

  /** Creates the tables once per server instance. Retries on the next request if it fails. */
  ensureSchema(): Promise<void> {
    this.ready ??= (async () => {
      for (const statement of SCHEMA) await this.query(statement);
    })().catch((error) => {
      this.ready = null;
      throw error;
    });
    return this.ready;
  }

  async getSession(sessionId: string): Promise<SessionState | null> {
    const [row] = await this.query(
      `SELECT id, created_at, last_generated_at, generated_count FROM sessions WHERE id = $1`,
      [sessionId],
    );
    return row
      ? {
          id: String(row.id),
          createdAt: new Date(iso(row.created_at)),
          lastGeneratedAt: new Date(iso(row.last_generated_at)),
          generatedCount: Number(row.generated_count),
        }
      : null;
  }

  async createSession(session: SessionState, alerts: SecurityAlert[], events: NewEvent[]) {
    // One statement, so a sandbox is never left half-created.
    const [row] = await this.query(
      `WITH s AS (
         INSERT INTO sessions (id, created_at, last_generated_at, generated_count)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (id) DO NOTHING
         RETURNING id
       ),
       ${insertAlertsAndEvents('s.id', '$5', '$6')}
       SELECT count(*)::int AS created FROM s`,
      [
        session.id,
        session.createdAt.toISOString(),
        session.lastGeneratedAt.toISOString(),
        session.generatedCount,
        JSON.stringify(alerts),
        JSON.stringify(events),
      ],
    );
    return Number(row?.created) === 1;
  }

  async deleteSession(sessionId: string) {
    await this.query(`DELETE FROM sessions WHERE id = $1`, [sessionId]);
  }

  async deleteSessionsBefore(cutoff: Date) {
    await this.query(`DELETE FROM sessions WHERE created_at < $1`, [cutoff.toISOString()]);
  }

  async claimGeneration(sessionId: string, expected: Date, now: Date, count: number) {
    const rows = await this.query(
      `UPDATE sessions
       SET last_generated_at = $3, generated_count = generated_count + $4
       WHERE id = $1 AND last_generated_at = $2
       RETURNING id`,
      [sessionId, expected.toISOString(), now.toISOString(), count],
    );
    return rows.length === 1;
  }

  async insertAlerts(sessionId: string, alerts: SecurityAlert[], events: NewEvent[]) {
    await this.query(
      `WITH ${insertAlertsAndEvents('$1', '$2', '$3')}
       SELECT count(*) FROM a`,
      [sessionId, JSON.stringify(alerts), JSON.stringify(events)],
    );
  }

  async listAlerts(sessionId: string) {
    const rows = await this.query(`SELECT ${ALERT_COLUMNS} FROM alerts WHERE session_id = $1`, [sessionId]);
    return rows.map(toAlert);
  }

  async getAlert(sessionId: string, alertId: string): Promise<AlertDetail | null> {
    const [row] = await this.query(`SELECT ${ALERT_COLUMNS} FROM alerts WHERE session_id = $1 AND id = $2`, [
      sessionId,
      alertId,
    ]);
    if (!row) return null;
    const events = await this.query(
      `SELECT type, actor, at FROM alert_events WHERE session_id = $1 AND alert_id = $2 ORDER BY at, id`,
      [sessionId, alertId],
    );
    return {
      ...toAlert(row),
      events: events.map((e): AlertEvent => ({ type: e.type as AlertEvent['type'], actor: String(e.actor), at: iso(e.at) })),
    };
  }

  async updateAlert(sessionId: string, alertId: string, changes: AlertChanges, event: NewEvent) {
    const keys = (Object.keys(changes) as (keyof AlertChanges)[]).filter((k) => k in UPDATABLE);
    if (keys.length === 0) return;
    const assignments = keys.map((key, i) => `${UPDATABLE[key]} = $${i + 3}`).join(', ');
    const n = keys.length + 3;
    await this.query(
      `WITH u AS (
         UPDATE alerts SET ${assignments}
         WHERE session_id = $1 AND id = $2
         RETURNING id
       )
       INSERT INTO alert_events (session_id, alert_id, type, actor, at)
       SELECT $1, u.id, $${n}, $${n + 1}, $${n + 2} FROM u`,
      [sessionId, alertId, ...keys.map((k) => changes[k] ?? null), event.type, event.actor, event.at],
    );
  }
}
