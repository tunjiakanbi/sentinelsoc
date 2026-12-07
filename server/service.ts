import type {
  AlertAction,
  AlertDetail,
  AlertsResponse,
  AlertUpdateResponse,
  DataSource,
  SecurityAlert,
} from '../shared/alert.js';
import { CURRENT_ANALYST } from '../shared/alert.js';
import { calculateKpis, sortAlerts } from '../shared/kpis.js';
import { SEED_ALERTS } from '../shared/seed.js';
import { alertsDue, generateAlert } from '../shared/simulator.js';
import type { NewEvent, SessionState, Store } from './store/types.js';

/** How long a visitor's sandbox lasts. Matches the session cookie's lifetime. */
export const SANDBOX_TTL_MS = 24 * 60 * 60 * 1000;

const MINUTE = 60_000;

export class NotFoundError extends Error {}

const EVENT_FOR = { assign: 'assigned', unassign: 'unassigned', contain: 'contained' } as const;

function startingAlerts(now: Date): { alerts: SecurityAlert[]; events: NewEvent[] } {
  const alerts = SEED_ALERTS.map(({ minutesAgo, ...seed }) => ({
    ...structuredClone(seed),
    createdAt: new Date(now.getTime() - minutesAgo * MINUTE).toISOString(),
    assignedTo: null,
    assignedAt: null,
    containedAt: null,
  }));
  return { alerts, events: alerts.map(createdEvent) };
}

const createdEvent = (alert: SecurityAlert): NewEvent => ({
  alertId: alert.id,
  type: 'created',
  actor: 'Defender XDR',
  at: alert.createdAt,
});

/**
 * The demo's rules: each visitor gets a sandbox seeded with the starting queue, new alerts
 * arrive over time, and analysts can assign, unassign and contain alerts.
 */
export class AlertService {
  private readonly store: Store;
  readonly source: DataSource;

  constructor(store: Store, source: DataSource = store.kind) {
    this.store = store;
    this.source = source;
  }

  /** Returns the visitor's session, creating and seeding it if it doesn't exist or has expired. */
  private async session(sessionId: string, now: Date): Promise<SessionState> {
    const existing = await this.store.getSession(sessionId);
    if (existing && now.getTime() - existing.createdAt.getTime() < SANDBOX_TTL_MS) return existing;

    // Tidy up expired sandboxes (this visitor's included) whenever a new one is made.
    await this.store.deleteSessionsBefore(new Date(now.getTime() - SANDBOX_TTL_MS));
    const session: SessionState = { id: sessionId, createdAt: now, lastGeneratedAt: now, generatedCount: 0 };
    const { alerts, events } = startingAlerts(now);
    const created = await this.store.createSession(session, alerts, events);
    // If a parallel request created it first, use theirs.
    return created ? session : ((await this.store.getSession(sessionId)) ?? session);
  }

  /** Adds any alerts that have become due since the last request. */
  private async generate(session: SessionState, alerts: SecurityAlert[], now: Date): Promise<SecurityAlert[]> {
    const open = alerts.filter((a) => a.containedAt === null).length;
    const count = alertsDue(session.lastGeneratedAt, now, open);
    if (count === 0) return [];
    // Only the request that claims the slot inserts, so parallel polls can't double up.
    if (!(await this.store.claimGeneration(session.id, session.lastGeneratedAt, now, count))) return [];

    const fresh = Array.from({ length: count }, (_, i) =>
      // Space them out so they don't all read "just now".
      generateAlert(session.id, session.generatedCount + i, new Date(now.getTime() - (count - 1 - i) * 45_000)),
    );
    await this.store.insertAlerts(session.id, fresh, fresh.map(createdEvent));
    return fresh;
  }

  async list(sessionId: string, now = new Date()): Promise<AlertsResponse> {
    const session = await this.session(sessionId, now);
    const alerts = await this.store.listAlerts(session.id);
    alerts.push(...(await this.generate(session, alerts, now)));
    return {
      alerts: sortAlerts(alerts),
      kpis: calculateKpis(alerts, now),
      serverTime: now.toISOString(),
      source: this.source,
    };
  }

  async get(sessionId: string, alertId: string, now = new Date()): Promise<AlertDetail> {
    await this.session(sessionId, now);
    const alert = await this.store.getAlert(sessionId, alertId);
    if (!alert) throw new NotFoundError(`No alert ${alertId}`);
    return alert;
  }

  async act(sessionId: string, alertId: string, action: AlertAction, now = new Date()): Promise<AlertUpdateResponse> {
    const alert = await this.get(sessionId, alertId, now);
    const at = now.toISOString();
    const event: NewEvent = { alertId, type: EVENT_FOR[action], actor: CURRENT_ANALYST, at };

    // Repeating an action that's already done changes nothing.
    const unchanged =
      (action === 'contain' && alert.containedAt !== null) ||
      (action === 'assign' && alert.assignedTo !== null) ||
      (action === 'unassign' && alert.assignedTo === null);

    if (!unchanged) {
      const changes =
        action === 'contain'
          ? { containedAt: at }
          : action === 'assign'
            ? { assignedTo: CURRENT_ANALYST, assignedAt: at }
            : { assignedTo: null, assignedAt: null };
      await this.store.updateAlert(sessionId, alertId, changes, event);
    }

    const [updated, alerts] = await Promise.all([
      this.store.getAlert(sessionId, alertId),
      this.store.listAlerts(sessionId),
    ]);
    return { alert: updated!, kpis: calculateKpis(alerts, now) };
  }

  /** Starts the visitor's sandbox again from the starting queue. */
  async reset(sessionId: string, now = new Date()): Promise<AlertsResponse> {
    await this.store.deleteSession(sessionId);
    return this.list(sessionId, now);
  }
}
