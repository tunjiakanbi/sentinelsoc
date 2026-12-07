import type { Severity } from '../../../shared/alert';

const STYLES: Record<Severity, { label: string; text: string; dot: string; bg: string }> = {
  Critical: { label: 'CRIT', text: 'text-critical-text', dot: 'bg-critical', bg: 'bg-critical-bg' },
  High: { label: 'HIGH', text: 'text-high', dot: 'bg-high', bg: 'bg-high-bg' },
  Medium: { label: 'MED', text: 'text-medium', dot: 'bg-medium', bg: 'bg-medium-bg' },
  Low: { label: 'LOW', text: 'text-low', dot: 'bg-low', bg: 'bg-low-bg' },
};

interface BadgeProps {
  severity: Severity;
  /** Contained alerts keep their severity label but turn grey. */
  contained?: boolean;
}

export function Badge({ severity, contained = false }: BadgeProps) {
  const style = contained ? { ...STYLES.Low, label: STYLES[severity].label } : STYLES[severity];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm px-2 py-[3px] text-[11px] font-semibold tracking-[0.04em] ${style.bg} ${style.text}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${style.dot}`} />
      <span aria-hidden="true">{style.label}</span>
      <span className="sr-only">
        {severity} severity{contained ? ', contained' : ''}
      </span>
    </span>
  );
}
