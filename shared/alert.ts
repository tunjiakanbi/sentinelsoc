/**
 * Domain types shared by the browser app (src/) and the API (api/, server/).
 * Times are ISO 8601 strings so they survive JSON; the browser formats them as "2m ago".
 */

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';

export const SEVERITIES: readonly Severity[] = ['Critical', 'High', 'Medium', 'Low'];

export interface AlertEntity {
  principalUser: string;
  sourceIpAsn: string;
  targetHost: string;
}

export interface SecurityAlert {
  id: string;
  severity: Severity;
  title: string;
  summary: string;
  mitreTactic: string;
  affectedAsset: string;
  createdAt: string;
  entities: AlertEntity;
  kqlQuery: string;
  assignedTo: string | null;
  assignedAt: string | null;
  containedAt: string | null;
}

export type AlertEventType = 'created' | 'assigned' | 'unassigned' | 'contained';

export interface AlertEvent {
  type: AlertEventType;
  actor: string;
  at: string;
}

export interface AlertDetail extends SecurityAlert {
  events: AlertEvent[];
}

export interface Kpis {
  /** Critical alerts that are neither assigned nor contained. */
  criticalUnassigned: number;
  /** Critical alerts raised in the last hour. */
  criticalLastHour: number;
  /** Mean time from an alert being raised to someone taking it (assigning or containing). */
  meanTimeToTriageSeconds: number;
  /** Change against the 7-day average, as a whole percentage (negative is faster). */
  meanTimeToTriageChangePct: number;
  contained24h: number;
  /** Share of contained alerts that met their severity's SLA, as a whole percentage. */
  slaMetPct: number;
}

export type DataSource = 'postgres' | 'memory' | 'offline';

export interface AlertsResponse {
  alerts: SecurityAlert[];
  kpis: Kpis;
  serverTime: string;
  source: DataSource;
}

export interface AlertUpdateResponse {
  alert: AlertDetail;
  kpis: Kpis;
}

export type AlertAction = 'assign' | 'unassign' | 'contain';

/** The analyst signed in to the demo console. */
export const CURRENT_ANALYST = 'T. Akanbi';
