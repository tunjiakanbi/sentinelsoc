import type { Kpis, SecurityAlert, Severity } from './alert.js';
import { SEVERITIES } from './alert.js';

/**
 * KPIs for the header cards, calculated from the visitor's alerts.
 *
 * The demo queue is a slice of a busier SOC, so each figure starts from a fixed
 * background workload (BASELINE) that the visitor's own alerts and actions add to.
 * With the starting queue this gives the figures in the original design:
 * 14 critical unassigned (+3 in the last hour), MTTT 4m 18s (-22% vs 7-day average)
 * and 39 contained with 100% SLA met.
 */
export const BASELINE = {
  criticalUnassigned: 12,
  criticalLastHour: 1,
  triagedCount: 40,
  meanTimeToTriageSeconds: 258,
  sevenDayMeanTimeToTriageSeconds: 331,
  contained24h: 39,
  containedWithinSla: 39,
} as const;

/** Time allowed from an alert being raised to containment. */
export const SLA_MINUTES: Record<Severity, number> = {
  Critical: 15,
  High: 60,
  Medium: 240,
  Low: 1440,
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const time = (iso: string) => new Date(iso).getTime();

/** When someone first acted on the alert: assigned it or contained it, whichever came first. */
function triagedAt(alert: SecurityAlert): number | null {
  const times = [alert.assignedAt, alert.containedAt].filter((t): t is string => t !== null).map(time);
  return times.length ? Math.min(...times) : null;
}

export function calculateKpis(alerts: readonly SecurityAlert[], now: Date): Kpis {
  const nowMs = now.getTime();
  const critical = alerts.filter((a) => a.severity === 'Critical');

  const triageSeconds = alerts
    .map((a) => {
      const at = triagedAt(a);
      return at === null ? null : Math.max(0, (at - time(a.createdAt)) / 1000);
    })
    .filter((s): s is number => s !== null);

  const mttt =
    (BASELINE.triagedCount * BASELINE.meanTimeToTriageSeconds + triageSeconds.reduce((sum, s) => sum + s, 0)) /
    (BASELINE.triagedCount + triageSeconds.length);

  const contained = alerts.filter((a) => a.containedAt !== null && nowMs - time(a.containedAt) <= DAY);
  const withinSla = contained.filter(
    (a) => time(a.containedAt!) - time(a.createdAt) <= SLA_MINUTES[a.severity] * 60 * 1000,
  );
  const containedTotal = BASELINE.contained24h + contained.length;

  return {
    criticalUnassigned:
      BASELINE.criticalUnassigned + critical.filter((a) => a.assignedTo === null && a.containedAt === null).length,
    criticalLastHour: BASELINE.criticalLastHour + critical.filter((a) => nowMs - time(a.createdAt) <= HOUR).length,
    meanTimeToTriageSeconds: Math.round(mttt),
    meanTimeToTriageChangePct: Math.round((mttt / BASELINE.sevenDayMeanTimeToTriageSeconds - 1) * 100),
    contained24h: containedTotal,
    slaMetPct: Math.floor(((BASELINE.containedWithinSla + withinSla.length) / containedTotal) * 100),
  };
}

/** Most severe first, then newest first. */
export function sortAlerts(alerts: readonly SecurityAlert[]): SecurityAlert[] {
  return [...alerts].sort(
    (a, b) =>
      SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || time(b.createdAt) - time(a.createdAt),
  );
}
