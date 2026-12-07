import type { ReactNode } from 'react';

interface KpiCardProps {
  label: string;
  value: ReactNode;
  change: string;
  tone: 'critical' | 'success';
  synced: string;
  loading?: boolean;
}

export function KpiCard({ label, value, change, tone, synced, loading = false }: KpiCardProps) {
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-surface px-5 py-[18px]">
      <div className="flex justify-between gap-3 text-[11px]">
        <h3 className="font-semibold text-fg-secondary uppercase">{label}</h3>
        <span className="shrink-0 text-accent">{synced}</span>
      </div>
      {loading ? (
        <div aria-hidden="true" className="flex h-[34px] items-center gap-2.5">
          <span className="h-6 w-14 animate-pulse rounded-sm bg-elevated motion-reduce:animate-none" />
          <span className="h-3 w-20 animate-pulse rounded-sm bg-elevated motion-reduce:animate-none" />
        </div>
      ) : (
        <p className="flex items-baseline gap-2.5">
          <span className="text-[28px] font-bold">{value}</span>
          <span className={`text-[12px] ${tone === 'critical' ? 'text-critical' : 'text-success'}`}>{change}</span>
        </p>
      )}
    </div>
  );
}
