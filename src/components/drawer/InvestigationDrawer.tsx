import { useEffect, useRef, useState, type CSSProperties } from 'react';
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

/** Must match --duration-drawer-out in tokens.css. */
export const DRAWER_EXIT_MS = 180;

/** Delay before each section rises in, so they arrive one after another (all done within ~450ms). */
const STAGGER_START_MS = 40;
const STAGGER_STEP_MS = 35;
const RISE = 'animate-rise-in motion-reduce:animate-none';
const riseDelay = (index: number): CSSProperties => ({
  animationDelay: `${STAGGER_START_MS + index * STAGGER_STEP_MS}ms`,
});

const EVENT_TEXT: Record<AlertEvent['type'], (actor: string) => string> = {
  created: (actor) => `Raised by ${actor}`,
  assigned: (actor) => `Assigned to ${actor}`,
  unassigned: (actor) => `Unassigned by ${actor}`,
  contained: (actor) => `Sessions revoked and host isolated by ${actor}`,
};

/**
 * A modal slide-over. While it's open the rest of the page is inert (see App), focus moves
 * into the drawer, Esc closes it, and focus goes back to the row that opened it.
 *
 * When `alert` becomes null the drawer plays its exit animation before leaving the page.
 * During the exit it's hidden from assistive technology and can't be clicked, and the
 * page behind is usable straight away. With reduced motion, entry and exit are quick fades.
 */
export function InvestigationDrawer({ alert, events, onClose, onAssign, onContain }: InvestigationDrawerProps) {
  const dialog = useRef<HTMLDivElement>(null);
  const open = alert !== null;

  // Keep showing the last alert while the exit animation plays.
  const [lastAlert, setLastAlert] = useState(alert);
  if (alert !== null && alert !== lastAlert) setLastAlert(alert);
  const closing = alert === null && lastAlert !== null;

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => setLastAlert(null), DRAWER_EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [closing]);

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

  const shown = alert ?? lastAlert;
  if (!shown) return null;
  const contained = shown.containedAt !== null;

  return (
    <>
      <div
        onClick={closing ? undefined : onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-scrim ${
          closing ? 'pointer-events-none animate-fade-out' : 'animate-fade-in'
        }`}
      />

      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-alert-title"
        aria-hidden={closing || undefined}
        inert={closing}
        tabIndex={-1}
        className={`fixed inset-y-0 right-0 z-50 flex w-[min(560px,100vw)] flex-col gap-5 overflow-y-auto border-l border-line bg-surface p-6 shadow-[-12px_0_32px_rgb(0_0_0/0.45)] outline-none max-sm:p-4 ${
          closing
            ? 'pointer-events-none animate-drawer-out motion-reduce:animate-fade-out'
            : 'animate-drawer-in motion-reduce:animate-fade-in'
        }`}
      >
        {/* Keyed by alert, so the sections rise in again if a different alert opens. */}
        <div key={shown.id} className="flex flex-1 flex-col gap-5">
          <div style={riseDelay(0)} className={`flex items-center justify-between ${RISE}`}>
            <div className="flex items-center gap-2.5">
              <Badge severity={shown.severity} contained={contained} />
              <span className="text-[13px] font-medium text-fg-secondary">{shown.id}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-keyshortcuts="Escape"
              className="rounded-sm border border-line px-2 py-1 text-[11px] font-medium text-fg-secondary uppercase transition-colors duration-(--duration-fast) hover:border-fg-muted hover:bg-elevated hover:text-fg"
            >
              Close [Esc]
            </button>
          </div>

          <div style={riseDelay(1)} className={`flex flex-col gap-2 ${RISE}`}>
            <h2 id="drawer-alert-title" className="text-[18px] font-semibold">
              {shown.title}
            </h2>
            <p className="text-[13px] leading-normal text-fg-secondary">{shown.summary}</p>
          </div>

          <dl
            style={riseDelay(2)}
            className={`flex flex-col gap-3 rounded-lg border border-line bg-elevated p-4 text-[12px] ${RISE}`}
          >
            {(
              [
                ['Principal User', shown.entities.principalUser],
                ['Source IP / ASN', shown.entities.sourceIpAsn],
                ['Target Host', shown.entities.targetHost],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="shrink-0 text-fg-secondary">{label}</dt>
                <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>

          <div
            style={riseDelay(3)}
            className={`flex flex-col gap-2 rounded-md border border-line bg-canvas p-3.5 ${RISE}`}
          >
            <h3 className="text-[11px] font-semibold text-accent">DEFENDER XDR · KQL TELEMETRY</h3>
            <code className="block font-mono text-[12px] leading-[1.55] break-words whitespace-pre-wrap text-fg-secondary">
              {shown.kqlQuery}
            </code>
          </div>

          <section
            style={riseDelay(4)}
            aria-labelledby="drawer-activity"
            className={`flex flex-col gap-2 ${RISE}`}
          >
            <h3 id="drawer-activity" className="text-[11px] font-semibold text-fg-secondary uppercase">
              Activity
            </h3>
            {events === null ? (
              <p className="text-[12px] text-fg-muted">Loading activity…</p>
            ) : (
              <ol className="flex flex-col gap-1.5 text-[12px]">
                {events.map((event) => (
                  // Keyed by the event itself, so a new entry fades in when it's added.
                  <li
                    key={`${event.type}-${event.at}`}
                    className="flex animate-fade-in gap-3 motion-reduce:animate-none"
                  >
                    <time dateTime={event.at} className="shrink-0 font-mono text-fg-muted">
                      {clockTime(event.at)}
                    </time>
                    <span className="text-fg-secondary">{EVENT_TEXT[event.type](event.actor)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <div style={riseDelay(5)} className={`mt-auto flex flex-wrap gap-3 ${RISE}`}>
            <button
              type="button"
              onClick={() => onContain(shown.id)}
              disabled={contained}
              className={`h-10 min-w-[220px] flex-1 rounded-md px-4 text-[13px] font-semibold transition-[background-color,transform] duration-(--duration-fast) ${
                contained
                  ? 'bg-elevated text-fg-muted'
                  : 'bg-accent text-accent-ink hover:bg-accent-hover active:scale-[0.98] motion-reduce:active:scale-100'
              }`}
            >
              {contained ? 'Host Isolated & Sessions Revoked' : 'Revoke Sessions & Isolate Host'}
            </button>
            <AssignButton assignedTo={shown.assignedTo} onClick={() => onAssign(shown.id)} />
          </div>
        </div>
      </div>
    </>
  );
}
