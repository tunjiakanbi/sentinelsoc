import type { AlertDetail, AlertEvent, SecurityAlert } from '../../shared/alert.js';

export interface SessionState {
  id: string;
  createdAt: Date;
  lastGeneratedAt: Date;
  generatedCount: number;
}

export interface NewEvent extends AlertEvent {
  alertId: string;
}

export interface AlertChanges {
  assignedTo?: string | null;
  assignedAt?: string | null;
  containedAt?: string;
}

/**
 * Persistence for one visitor's sandbox. Every method is scoped to a session ID, so one
 * visitor can never read or change another's alerts. Business rules live in server/service.ts.
 */
export interface Store {
  readonly kind: 'postgres' | 'memory';
  getSession(sessionId: string): Promise<SessionState | null>;
  /** Creates the session with its starting alerts. Returns false if it already existed. */
  createSession(session: SessionState, alerts: SecurityAlert[], events: NewEvent[]): Promise<boolean>;
  /** Deletes one session with its alerts and events. */
  deleteSession(sessionId: string): Promise<void>;
  /** Deletes sessions created before the cutoff, with their alerts and events. */
  deleteSessionsBefore(cutoff: Date): Promise<void>;
  /**
   * Records that `count` alerts were generated, but only if no other request got there first
   * (lastGeneratedAt still equals `expected`). Returns false if another request won.
   */
  claimGeneration(sessionId: string, expected: Date, now: Date, count: number): Promise<boolean>;
  insertAlerts(sessionId: string, alerts: SecurityAlert[], events: NewEvent[]): Promise<void>;
  listAlerts(sessionId: string): Promise<SecurityAlert[]>;
  getAlert(sessionId: string, alertId: string): Promise<AlertDetail | null>;
  updateAlert(sessionId: string, alertId: string, changes: AlertChanges, event: NewEvent): Promise<void>;
}
