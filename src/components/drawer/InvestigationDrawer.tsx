import { useEffect, useRef } from 'react';
import type { AlertEvent, SecurityAlert } from '../../../shared/alert';
import { clockTime } from '../../utils/time';
import { Badge } from '../triage/Badge';
import { AssignButton } from '../ui/AssignButton';

interface InvestigationDrawerProps {
  alert: SecurityAlert | null;
  /** The alert's activity, or null while it loads. */
  events: AlertEvent[] | null;
  onClose: () => void;
  onAssign: (alertId: string) => void;
  onContain: (alertId: string) => void;
}

const EVENT_TEXT: Record<AlertEvent['type'], (actor: string) => string> = {
  created: (actor) => `Raised by ${actor}`,
  assigned: (actor) => `Assigned to ${actor}`,
  unassigned: (actor) => `Unassigned by ${actor}`,
  contained: (actor) => `Sessions revoked and host isolated by ${actor}`,
};

/**
 * A modal slide-over. While it's open the rest of the page is inert (see App), focus moves
 * into the drawer, Esc closes it, and focus goes back to the row that opened it.
 */
export function InvestigationDrawer({ alert, events, onClose, onAssign, onContain }: InvestigationDrawerProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const open = alert !== null;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!alert) return null;
  const contained = alert.containedAt !== null;

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-40 animate-fade-in bg-scrim motion-reduce:animate-none"
      />

      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-alert-title"
        tabIndex={-1}
        className="fixed inset-y-0 right-0 z-50 flex w-[min(560px,100vw)] animate-drawer-in flex-col gap-5 overflow-y-auto border-l border-line bg-surface p-6 shadow-[-12px_0_32px_rgb(0_0_0/0.45)] outline-none motion-reduce:animate-none max-sm:p-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Badge severity={alert.severity} contained={contained} />
            <span className="text-[13px] font-medium text-fg-secondary">{alert.id}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-keyshortcuts="Escape"
            className="rounded-sm border border-line px-2 py-1 text-[11px] font-medium text-fg-secondary uppercase hover:border-fg-muted hover:text-fg"
          >
            Close [Esc]
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <h2 id="drawer-alert-title" className="text-[18px] font-semibold">
            {alert.title}
          </h2>
          <p className="text-[13px] leading-normal text-fg-secondary">{alert.summary}</p>
        </div>

        <dl className="flex flex-col gap-3 rounded-lg border border-line bg-elevated p-4 text-[12px]">
          {(
            [
              ['Principal User', alert.entities.principalUser],
              ['Source IP / ASN', alert.entities.sourceIpAsn],
              ['Target Host', alert.entities.targetHost],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="shrink-0 text-fg-secondary">{label}</dt>
              <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-2 rounded-md border border-line bg-canvas p-3.5">
          <h3 className="text-[11px] font-semibold text-accent">DEFENDER XDR · KQL TELEMETRY</h3>
          <code className="block font-mono text-[12px] leading-[1.55] break-words whitespace-pre-wrap text-fg-secondary">
            {alert.kqlQuery}
          </code>
        </div>

        <section aria-labelledby="drawer-activity" className="flex flex-col gap-2">
          <h3 id="drawer-activity" className="text-[11px] font-semibold text-fg-secondary uppercase">
            Activity
          </h3>
          {events === null ? (
            <p className="text-[12px] text-fg-muted">Loading activity…</p>
          ) : (
            <ol className="flex flex-col gap-1.5 text-[12px]">
              {events.map((event, i) => (
                <li key={`${event.type}-${event.at}-${i}`} className="flex gap-3">
                  <time dateTime={event.at} className="shrink-0 font-mono text-fg-muted">
                    {clockTime(event.at)}
                  </time>
                  <span className="text-fg-secondary">{EVENT_TEXT[event.type](event.actor)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className="mt-auto flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onContain(alert.id)}
            disabled={contained}
            className={`h-10 min-w-[220px] flex-1 rounded-md px-4 text-[13px] font-semibold transition-colors duration-[120ms] ${
              contained ? 'cursor-default bg-elevated text-fg-muted' : 'bg-accent text-accent-ink hover:bg-accent-hover'
            }`}
          >
            {contained ? 'Host Isolated & Sessions Revoked' : 'Revoke Sessions & Isolate Host'}
          </button>
          <AssignButton assignedTo={alert.assignedTo} onClick={() => onAssign(alert.id)} />
        </div>
      </div>
    </>
  );
}
