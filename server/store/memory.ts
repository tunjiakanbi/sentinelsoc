import type { AlertDetail, AlertEvent, SecurityAlert } from '../../shared/alert.js';
import type { AlertChanges, NewEvent, SessionState, Store } from './types.js';

interface Sandbox {
  session: SessionState;
  alerts: Map<string, SecurityAlert>;
  events: NewEvent[];
}

/**
 * Keeps sandboxes in memory. Used for local development without a database, in tests,
 * and in the browser when the API can't be reached. On Vercel without a database each
 * server instance has its own copy, so a visitor's changes may reset now and then.
 */
export class MemoryStore implements Store {
  readonly kind = 'memory' as const;
  private sandboxes = new Map<string, Sandbox>();

  async getSession(sessionId: string) {
    const sandbox = this.sandboxes.get(sessionId);
    return sandbox ? { ...sandbox.session } : null;
  }

  async createSession(session: SessionState, alerts: SecurityAlert[], events: NewEvent[]) {
    if (this.sandboxes.has(session.id)) return false;
    this.sandboxes.set(session.id, {
      session: { ...session },
      alerts: new Map(alerts.map((a) => [a.id, structuredClone(a)])),
      events: [...events],
    });
    return true;
  }

  async deleteSession(sessionId: string) {
    this.sandboxes.delete(sessionId);
  }

  async deleteSessionsBefore(cutoff: Date) {
    for (const [id, sandbox] of this.sandboxes) {
      if (sandbox.session.createdAt < cutoff) this.sandboxes.delete(id);
    }
  }

  async claimGeneration(sessionId: string, expected: Date, now: Date, count: number) {
    const session = this.sandboxes.get(sessionId)?.session;
    if (!session || session.lastGeneratedAt.getTime() !== expected.getTime()) return false;
    session.lastGeneratedAt = now;
    session.generatedCount += count;
    return true;
  }

  async insertAlerts(sessionId: string, alerts: SecurityAlert[], events: NewEvent[]) {
    const sandbox = this.sandboxes.get(sessionId);
    if (!sandbox) return;
    for (const alert of alerts) {
      if (!sandbox.alerts.has(alert.id)) sandbox.alerts.set(alert.id, structuredClone(alert));
    }
    sandbox.events.push(...events);
  }

  async listAlerts(sessionId: string) {
    const sandbox = this.sandboxes.get(sessionId);
    return sandbox ? [...sandbox.alerts.values()].map((a) => structuredClone(a)) : [];
  }

  async getAlert(sessionId: string, alertId: string): Promise<AlertDetail | null> {
    const sandbox = this.sandboxes.get(sessionId);
    const alert = sandbox?.alerts.get(alertId);
    if (!sandbox || !alert) return null;
    const events: AlertEvent[] = sandbox.events
      .filter((e) => e.alertId === alertId)
      .map(({ type, actor, at }) => ({ type, actor, at }))
      .sort((a, b) => a.at.localeCompare(b.at));
    return { ...structuredClone(alert), events };
  }

  async updateAlert(sessionId: string, alertId: string, changes: AlertChanges, event: NewEvent) {
    const sandbox = this.sandboxes.get(sessionId);
    const alert = sandbox?.alerts.get(alertId);
    if (!sandbox || !alert) return;
    Object.assign(alert, changes);
    sandbox.events.push(event);
  }
}
