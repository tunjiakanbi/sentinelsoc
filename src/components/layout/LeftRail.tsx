import { Activity, Settings, Shield } from 'lucide-react';

const ITEM = 'flex size-9 items-center justify-center rounded-md';
// Placeholders don't react to hover, so they don't look usable; the cursor says why (not-allowed).
const SOON = `${ITEM} text-fg-muted`;

/** The queue is the only workspace so far; the others are placeholders. */
export function LeftRail() {
  return (
    <nav
      aria-label="Primary Workspace Navigation"
      className="flex w-14 shrink-0 flex-col items-center gap-3.5 border-r border-line bg-surface py-4"
    >
      <button
        type="button"
        aria-label="Active Triage Queue"
        aria-current="page"
        className={`${ITEM} border border-accent/35 bg-accent/12 text-accent transition-colors duration-(--duration-fast) hover:border-accent/60 hover:bg-accent/20`}
      >
        <Shield size={18} aria-hidden="true" />
      </button>
      <button type="button" aria-label="Threat Intelligence (coming soon)" aria-disabled="true" title="Coming soon" className={SOON}>
        <Activity size={18} aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Console Settings (coming soon)"
        aria-disabled="true"
        title="Coming soon"
        className={`${SOON} mt-auto`}
      >
        <Settings size={18} aria-hidden="true" />
      </button>
    </nav>
  );
}
