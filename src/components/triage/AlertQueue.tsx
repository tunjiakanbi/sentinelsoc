import type { SecurityAlert } from '../../../shared/alert';
import type { LoadStatus } from '../../hooks/useAlerts';
import { timeAgo } from '../../utils/time';
import { Badge } from './Badge';

interface AlertQueueProps {
  alerts: SecurityAlert[];
  status: LoadStatus;
  error: string | null;
  selectedAlertId: string | null;
  now: number;
  onSelectAlert: (alert: SecurityAlert) => void;
  onRetry: () => void;
  onReset: () => void;
}

/**
 * Rows switch layout on the queue's own width (a container query), not the window's:
 * a six-column table row from 56rem up, and a stacked card below that.
 */
const ROW_LAYOUT = [
  'grid w-full items-center gap-x-3 gap-y-1.5 px-5 py-3 text-left',
  "grid-cols-[auto_1fr_auto] [grid-template-areas:'badge_id_time'_'title_title_title'_'meta_meta_meta']",
  '@4xl:grid-cols-[84px_88px_minmax(260px,1fr)_210px_155px_64px] @4xl:gap-y-0',
  "@4xl:[grid-template-areas:'badge_id_title_tactic_asset_time']",
].join(' ');

/** A cyan bar on the row's left edge: faint while pointing at it, full while it's open in the drawer. */
const EDGE_HOVER = 'hover:shadow-[inset_2px_0_0_color-mix(in_oklab,var(--color-accent)_40%,transparent)]';
const EDGE_SELECTED = 'shadow-[inset_2px_0_0_var(--color-accent)]';

function SkeletonRows() {
  const bar = 'animate-pulse rounded-sm bg-elevated motion-reduce:animate-none';
  return (
    <ul aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="border-b border-line last:border-b-0">
          <div className={`${ROW_LAYOUT} min-h-[61px]`}>
            <span className={`${bar} h-5 w-14 [grid-area:badge]`} />
            <span className={`${bar} h-3 w-16 [grid-area:id]`} />
            <span className={`${bar} h-3.5 w-3/4 [grid-area:title]`} />
            <span className={`${bar} h-5 w-40 [grid-area:meta] @4xl:[grid-area:tactic]`} />
            <span className={`${bar} hidden h-3 w-28 @4xl:block @4xl:[grid-area:asset]`} />
            <span className={`${bar} h-3 w-10 justify-self-end [grid-area:time]`} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function AlertRow({
  alert,
  selected,
  now,
  onSelect,
}: {
  alert: SecurityAlert;
  selected: boolean;
  now: number;
  onSelect: () => void;
}) {
  const contained = alert.containedAt !== null;
  const secondary = contained ? 'text-fg-muted' : 'text-fg-secondary';

  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        aria-haspopup="dialog"
        data-alert-row={alert.id}
        onClick={onSelect}
        className={`${ROW_LAYOUT} transition-[background-color,box-shadow] duration-(--duration-fast) ease-out focus-visible:-outline-offset-2 ${
          selected ? `bg-selected ${EDGE_SELECTED}` : `hover:bg-elevated ${EDGE_HOVER}`
        }`}
      >
        <span className="flex [grid-area:badge]">
          <Badge severity={alert.severity} contained={contained} />
        </span>

        <span className={`font-mono text-[12px] [grid-area:id] ${secondary}`}>{alert.id}</span>

        <span
          className={`line-clamp-2 text-[13px] font-medium [grid-area:title] @4xl:block @4xl:truncate ${
            selected ? 'text-accent' : contained ? 'text-fg-muted' : 'text-fg'
          }`}
        >
          {alert.title}
        </span>

        {/* On narrow cards the tactic and asset share a wrapping line; on wide rows they're separate columns. */}
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 [grid-area:meta] @4xl:contents">
          <span
            className={`justify-self-start rounded-sm border px-2 py-[3px] text-[11px] font-medium whitespace-nowrap @4xl:[grid-area:tactic] ${
              contained ? 'border-line text-fg-muted' : 'border-accent/25 bg-accent/10 text-accent'
            }`}
          >
            {alert.mitreTactic}
          </span>
          <span className={`truncate font-mono text-[12px] @4xl:[grid-area:asset] ${secondary}`}>{alert.affectedAsset}</span>
        </span>

        <span className="text-right text-[12px] whitespace-nowrap text-fg-muted [grid-area:time]">
          {contained ? (
            'Contained'
          ) : (
            <time dateTime={alert.createdAt}>{timeAgo(alert.createdAt, now)}</time>
          )}
        </span>
      </button>
    </li>
  );
}

export function AlertQueue({
  alerts,
  status,
  error,
  selectedAlertId,
  now,
  onSelectAlert,
  onRetry,
  onReset,
}: AlertQueueProps) {
  const open = alerts.filter((a) => a.containedAt === null).length;

  return (
    <section aria-labelledby="queue-heading" className="@container overflow-hidden rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <h2 id="queue-heading" className="text-[14px] font-semibold whitespace-nowrap">
            Active Triage Queue{status === 'ready' && ` (${open})`}
          </h2>
          <span className="hidden rounded-sm border border-line bg-elevated px-2 py-0.5 text-[11px] text-fg-muted sm:inline">
            Sorted by Severity
          </span>
        </div>
        <div className="flex items-center gap-4 text-[12px] text-fg-secondary">
          <span className="hidden sm:inline">Click any row to inspect telemetry</span>
          {status === 'ready' && (
            <button
              type="button"
              onClick={onReset}
              className="rounded-sm underline-offset-2 transition-colors duration-(--duration-fast) hover:text-accent hover:underline"
            >
              Reset demo
            </button>
          )}
        </div>
      </div>

      {status === 'loading' && (
        <>
          <p role="status" className="sr-only">
            Loading alerts…
          </p>
          <SkeletonRows />
        </>
      )}

      {status === 'error' && (
        <div role="alert" className="flex flex-col items-center gap-3 px-5 py-12 text-center">
          <p className="text-[13px] text-fg-secondary">Couldn’t load the alert queue. {error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="h-9 rounded-md border border-line bg-elevated px-4 text-[13px] font-medium transition-[border-color,transform] duration-(--duration-fast) hover:border-fg-muted active:scale-[0.98] motion-reduce:active:scale-100"
          >
            Try again
          </button>
        </div>
      )}

      {status === 'ready' && alerts.length === 0 && (
        <p className="px-5 py-12 text-center text-[13px] text-fg-secondary">Queue clear. New alerts will appear here.</p>
      )}

      {status === 'ready' && alerts.length > 0 && (
        <ul>
          {alerts.map((alert) => (
            <AlertRow
              key={alert.id}
              alert={alert}
              selected={alert.id === selectedAlertId}
              now={now}
              onSelect={() => onSelectAlert(alert)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
