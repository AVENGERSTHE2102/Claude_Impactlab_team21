interface StatCardProps {
  label: string;
  value: number | string;
  /** Optional accent: 'green' | 'amber' | 'red' | 'coral' */
  accent?: 'green' | 'amber' | 'red' | 'coral';
  sub?: string;
}

const accentClasses: Record<string, string> = {
  green: 'text-success',
  amber: 'text-accent-amber',
  red: 'text-error',
  coral: 'text-primary',
};

export function StatCard({ label, value, accent, sub }: StatCardProps) {
  const valueClass = accent ? accentClasses[accent] : 'text-ink';
  return (
    <div className="bg-surface-card border border-hairline rounded-lg px-5 py-4 flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wider text-muted-soft">{label}</span>
      <span className={`text-3xl font-display font-semibold ${valueClass} leading-none`}>
        {value}
      </span>
      {sub && <span className="text-xs text-muted-soft mt-0.5">{sub}</span>}
    </div>
  );
}
