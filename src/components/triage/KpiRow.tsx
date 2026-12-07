import type { Kpis } from '../../../shared/alert';
import { duration, syncedAgo } from '../../utils/time';
import { KpiCard } from './KpiCard';

interface KpiRowProps {
  kpis: Kpis | null;
  syncedAt: number | null;
  now: number;
}

export function KpiRow({ kpis, syncedAt, now }: KpiRowProps) {
  const synced = syncedAgo(syncedAt, now);
  const loading = kpis === null;
  const change = kpis?.meanTimeToTriageChangePct ?? 0;

  return (
    <section aria-labelledby="kpi-heading" className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-4">
      <h2 id="kpi-heading" className="sr-only">
        Key metrics
      </h2>
      <KpiCard
        label="Critical unassigned"
        value={kpis?.criticalUnassigned}
        change={`+${kpis?.criticalLastHour ?? 0} in last 1h`}
        tone="critical"
        synced={synced}
        loading={loading}
      />
      <KpiCard
        label="Mean time to triage (MTTT)"
        value={kpis && duration(kpis.meanTimeToTriageSeconds)}
        change={`${change > 0 ? '+' : ''}${change}% vs 7d avg`}
        tone={change > 0 ? 'critical' : 'success'}
        synced={synced}
        loading={loading}
      />
      <KpiCard
        label="Contained (last 24h)"
        value={kpis?.contained24h}
        change={`${kpis?.slaMetPct ?? 100}% SLA met`}
        tone={(kpis?.slaMetPct ?? 100) >= 95 ? 'success' : 'critical'}
        synced={synced}
        loading={loading}
      />
    </section>
  );
}
