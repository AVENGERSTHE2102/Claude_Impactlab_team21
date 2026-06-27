import type { Band } from '@/lib/types2';

interface ConfidenceBarProps {
  score: number;
  error_margin: number;
  band: Band | string;
}

const BAND_CONFIG: Record<string, { label: string; barColor: string; labelClass: string }> = {
  AUTO_MERGE: {
    label: 'AUTO MERGE',
    barColor: 'bg-success',
    labelClass: 'bg-success/10 text-success border-success/30',
  },
  REVIEW: {
    label: 'REVIEW',
    barColor: 'bg-accent-amber',
    labelClass: 'bg-accent-amber/10 text-accent-amber border-accent-amber/30',
  },
  IGNORE: {
    label: 'IGNORE',
    barColor: 'bg-muted-soft',
    labelClass: 'bg-surface-card text-muted border-hairline',
  },
};

export function ConfidenceBar({ score, error_margin, band }: ConfidenceBarProps) {
  const cfg = BAND_CONFIG[band] ?? BAND_CONFIG['IGNORE'];
  const pct = Math.round(score * 100);
  const marginPct = Math.round(error_margin * 100);

  // Clamp to [0, 100]
  const barLeft = Math.max(0, pct - marginPct);
  const barRight = Math.min(100, pct + marginPct);
  const marginWidth = barRight - barLeft;

  return (
    <div className="flex items-center gap-3">
      {/* Band label */}
      <span
        className={`shrink-0 text-[10px] font-mono font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${cfg.labelClass}`}
      >
        {cfg.label}
      </span>

      {/* Bar */}
      <div className="flex-1 relative h-2.5 bg-cream-strong rounded-full overflow-hidden">
        {/* Error margin shaded region */}
        <div
          className="absolute top-0 bottom-0 bg-current opacity-15 rounded-full"
          style={{ left: `${barLeft}%`, width: `${marginWidth}%` }}
        />
        {/* Score bar */}
        <div
          className={`absolute top-0 bottom-0 ${cfg.barColor} rounded-full`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Score label */}
      <span className="shrink-0 text-xs font-mono text-body-strong w-12 text-right">
        {pct}%<span className="text-muted-soft text-[10px]"> ±{marginPct}</span>
      </span>
    </div>
  );
}
