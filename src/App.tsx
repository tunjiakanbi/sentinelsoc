import { useCallback, useEffect, useRef, useState } from 'react';
import type { AlertAction, AlertEvent } from '../shared/alert';
import { api } from './api/client';
import { InvestigationDrawer } from './components/drawer/InvestigationDrawer';
import { LeftRail } from './components/layout/LeftRail';
import { TopNav } from './components/layout/TopNav';
import { AlertQueue } from './components/triage/AlertQueue';
import { KpiRow } from './components/triage/KpiRow';
import { Toast, type ToastMessage } from './components/ui/Toast';
import { useAlerts } from './hooks/useAlerts';
import { useNow } from './hooks/useNow';

const TOAST_MS = 4000;

export function App() {
  const [announcement, setAnnouncement] = useState('');
  const { alerts, kpis, status, error, syncedAt, refresh, act, reset } = useAlerts({
    onNewAlerts: (count) => setAnnouncement(`${count} new ${count === 1 ? 'alert' : 'alerts'} in the queue.`),
  });
  const now = useNow();

  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  // The open alert's activity timeline, tagged with its ID so a previous alert's is never shown.
  const [timeline, setTimeline] = useState<{ alertId: string; events: AlertEvent[] } | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastId = useRef(0);

  const selectedAlert = alerts.find((a) => a.id === selectedAlertId) ?? null;
  const events = timeline && timeline.alertId === selectedAlertId ? timeline.events : null;

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    toastId.current += 1;
    setToast({ id: toastId.current, text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Load the selected alert's activity timeline.
  useEffect(() => {
    if (!selectedAlertId) return;
    let current = true;
    api
      .getAlert(selectedAlertId)
      .then((detail) => current && setTimeline({ alertId: detail.id, events: detail.events }))
      .catch(() => current && setTimeline({ alertId: selectedAlertId, events: [] }));
    return () => {
      current = false;
    };
  }, [selectedAlertId]);

  const closeDrawer = useCallback(() => setSelectedAlertId(null), []);

  const runAction = async (alertId: string, action: AlertAction) => {
    const alert = alerts.find((a) => a.id === alertId);
    try {
      const updated = await act(alertId, action);
      setTimeline({ alertId, events: updated.events });
      if (action === 'contain' && alert) showToast(`Sessions revoked & ${alert.affectedAsset} isolated`);
    } catch (caught) {
      showToast(`Couldn’t ${action} ${alertId}. ${caught instanceof Error ? caught.message : ''}`.trim(), 'error');
    }
  };

  const handleContain = (alertId: string) => {
    closeDrawer();
    void runAction(alertId, 'contain');
  };

  const handleAssign = (alertId: string) => {
    const alert = alerts.find((a) => a.id === alertId);
    void runAction(alertId, alert?.assignedTo ? 'unassign' : 'assign');
  };

  const handleReset = async () => {
    try {
      await reset();
      showToast('Demo reset to the starting queue');
    } catch {
      showToast('Couldn’t reset the demo. Try again.', 'error');
    }
  };

  return (
    <>
      {/* Everything behind the drawer is inert while it's open, so focus stays in the drawer. */}
      <div inert={selectedAlert !== null} className="flex min-h-screen flex-col bg-canvas font-sans text-fg">
        <TopNav />

        <div className="flex flex-1">
          <LeftRail />

          <main className="flex min-w-0 max-w-[1440px] flex-1 flex-col gap-5 p-4 sm:p-6">
            <KpiRow kpis={kpis} syncedAt={syncedAt} now={now} />
            <AlertQueue
              alerts={alerts}
              status={status}
              error={error}
              selectedAlertId={selectedAlertId}
              now={now}
              onSelectAlert={(alert) => setSelectedAlertId(alert.id)}
              onRetry={() => void refresh()}
              onReset={() => void handleReset()}
            />
          </main>
        </div>
      </div>

      <InvestigationDrawer
        alert={selectedAlert}
        events={events}
        onClose={closeDrawer}
        onAssign={handleAssign}
        onContain={handleContain}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </>
  );
}

export default App;
