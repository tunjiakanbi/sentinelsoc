export function TopNav() {
  return (
    <header className="flex h-14 items-center justify-between gap-4 border-b border-line bg-surface px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <h1 className="text-[15px] font-bold tracking-[-0.01em]">
          Sentinel<span className="text-accent">SOC</span>
        </h1>
        <span className="truncate rounded-sm border border-line bg-elevated px-2 py-[3px] font-mono text-[11px] text-fg-secondary">
          PROD-US-EAST<span className="hidden sm:inline"> · ENTRA + DEFENDER</span>
        </span>
      </div>

      <span
        role="img"
        aria-label="Signed in as Tunji Akanbi, SOC Analyst"
        title="Tunji Akanbi · SOC Analyst"
        className="flex size-[30px] shrink-0 items-center justify-center rounded-full border border-accent bg-accent/16 text-[11px] font-semibold text-accent"
      >
        TA
      </span>
    </header>
  );
}
