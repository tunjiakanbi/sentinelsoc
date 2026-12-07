import { useCallback, useEffect, useRef, useState } from 'react';
import type { AlertAction, AlertDetail, DataSource, Kpis, SecurityAlert } from '../../shared/alert';
import { CURRENT_ANALYST } from '../../shared/alert';
import { api } from '../api/client';

export const POLL_INTERVAL_MS = 15_000;

export type LoadStatus = 'loading' | 'ready' | 'error';

interface State {
  status: LoadStatus;
  alerts: SecurityAlert[];
  kpis: Kpis | null;
  source: DataSource | null;
  syncedAt: number | null;
  error: string | null;
}

const INITIAL: State = { status: 'loading', alerts: [], kpis: null, source: null, syncedAt: null, error: null };

/** What an action does to an alert, applied straight away so the UI doesn't wait for the server. */
function optimistic(alert: SecurityAlert, action: AlertAction, at: string): SecurityAlert {
  if (action === 'contain') return alert.containedAt ? alert : { ...alert, containedAt: at };
  if (action === 'assign') return { ...alert, assignedTo: CURRENT_ANALYST, assignedAt: at };
  return { ...alert, assignedTo: null, assignedAt: null };
}

function withoutEvents(detail: AlertDetail): SecurityAlert {
  const alert: SecurityAlert & { events?: unknown } = { ...detail };
  delete alert.events;
  return alert;
}

interface Options {
  /** Called with the number of alerts that arrived since the last refresh. */
  onNewAlerts?: (count: number) => void;
}

/**
 * The alert queue and KPIs from the API, refreshed every 15 seconds while the tab is visible.
 * Actions update the queue at once and roll back if the server rejects them.
 */
export function useAlerts({ onNewAlerts }: Options = {}) {
  const [state, setState] = useState<State>(INITIAL);
  const known = useRef<Set<string> | null>(null);
  const pending = useRef(0);
  const onNewAlertsRef = useRef(onNewAlerts);
  const latest = useRef(state);
  useEffect(() => {
    onNewAlertsRef.current = onNewAlerts;
    latest.current = state;
  });

  const apply = useCallback((alerts: SecurityAlert[], kpis: Kpis, source: DataSource) => {
    const ids = new Set(alerts.map((a) => a.id));
    if (known.current) {
      const fresh = alerts.filter((a) => !known.current!.has(a.id)).length;
      if (fresh > 0) onNewAlertsRef.current?.(fresh);
    }
    known.current = ids;
    setState({ status: 'ready', alerts, kpis, source, syncedAt: Date.now(), error: null });
  }, []);

  const refresh = useCallback(async () => {
    // Don't overwrite optimistic changes with a response that started before them.
    if (pending.current > 0) return;
    try {
      const data = await api.listAlerts();
      if (pending.current === 0) apply(data.alerts, data.kpis, data.source);
    } catch (error) {
      setState((s) =>
        s.status === 'ready' ? s : { ...s, status: 'error', error: error instanceof Error ? error.message : String(error) },
      );
    }
  }, [apply]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    void refresh();
    const timer = window.setInterval(tick, POLL_INTERVAL_MS);
    // Catch up straight away when the visitor comes back to the tab.
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh]);

  /** Runs an action. Resolves with the updated alert, or rejects after rolling back. */
  const act = useCallback(async (alertId: string, action: AlertAction): Promise<AlertDetail> => {
    const previous = latest.current.alerts.find((a) => a.id === alertId);
    const at = new Date().toISOString();
    setState((s) => ({ ...s, alerts: s.alerts.map((a) => (a.id === alertId ? optimistic(a, action, at) : a)) }));

    pending.current += 1;
    try {
      const { alert, kpis } = await api.act(alertId, action);
      setState((s) => ({
        ...s,
        kpis,
        syncedAt: Date.now(),
        alerts: s.alerts.map((a) => (a.id === alert.id ? withoutEvents(alert) : a)),
      }));
      return alert;
    } catch (error) {
      if (previous) setState((s) => ({ ...s, alerts: s.alerts.map((a) => (a.id === alertId ? previous : a)) }));
      throw error;
    } finally {
      pending.current -= 1;
    }
  }, []);

  const reset = useCallback(async () => {
    pending.current += 1;
    try {
      const data = await api.reset();
      known.current = null;
      apply(data.alerts, data.kpis, data.source);
    } finally {
      pending.current -= 1;
    }
  }, [apply]);

  return { ...state, refresh, act, reset };
}
