import type { FieldFeature, Person } from '@/lib/types2';
import { CheckCircle, AlertCircle, XCircle, MinusCircle } from 'lucide-react';

interface FieldDiffProps {
  features: FieldFeature[];
  a: Person;
  b: Person;
}

interface FieldSpec {
  key: string;
  label: string;
  getValue: (p: Person) => string | null | undefined;
}

const FIELDS: FieldSpec[] = [
  { key: 'name', label: 'Name', getValue: (p) => p.name_raw },
  { key: 'gender', label: 'Gender', getValue: (p) => p.gender },
  { key: 'age_band', label: 'Age band', getValue: (p) => p.age_band },
  { key: 'language', label: 'Language', getValue: (p) => p.language },
  { key: 'last_seen', label: 'Last seen', getValue: (p) => p.last_seen_raw },
  { key: 'appearance', label: 'Appearance', getValue: (p) => p.appearance_text },
  {
    key: 'mobile_last4',
    label: 'Mobile last 4',
    getValue: (p) => (p.mobile_last4 ? `•••• ${p.mobile_last4}` : null),
  },
];

function matchIcon(sim: number) {
  if (sim >= 0.7)
    return <CheckCircle size={14} className="text-success shrink-0" />;
  if (sim >= 0.4)
    return <AlertCircle size={14} className="text-accent-amber shrink-0" />;
  if (sim > 0)
    return <XCircle size={14} className="text-error shrink-0" />;
  return <MinusCircle size={14} className="text-muted-soft shrink-0" />;
}

function matchClass(sim: number, applicable: boolean) {
  if (!applicable) return 'text-muted-soft';
  if (sim >= 0.7) return 'text-success';
  if (sim >= 0.4) return 'text-accent-amber';
  return 'text-error';
}

export function FieldDiff({ features, a, b }: FieldDiffProps) {
  const featureMap = new Map<string, FieldFeature>(features.map((f) => [f.field, f]));

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-separate border-spacing-y-0.5">
        <thead>
          <tr className="text-left">
            <th className="w-24 text-xs font-medium text-muted-soft uppercase tracking-wider pb-2">
              Field
            </th>
            <th className="text-xs font-medium text-muted-soft uppercase tracking-wider pb-2 px-2">
              Report A
              {a.role === 'LOST' && (
                <span className="ml-1 text-[10px] bg-error/10 text-error px-1 rounded">LOST</span>
              )}
              {a.role === 'FOUND' && (
                <span className="ml-1 text-[10px] bg-success/10 text-success px-1 rounded">FOUND</span>
              )}
            </th>
            <th className="w-10 pb-2" />
            <th className="text-xs font-medium text-muted-soft uppercase tracking-wider pb-2 px-2">
              Report B
              {b.role === 'LOST' && (
                <span className="ml-1 text-[10px] bg-error/10 text-error px-1 rounded">LOST</span>
              )}
              {b.role === 'FOUND' && (
                <span className="ml-1 text-[10px] bg-success/10 text-success px-1 rounded">FOUND</span>
              )}
            </th>
            <th className="w-16 text-xs font-medium text-muted-soft uppercase tracking-wider pb-2 text-right">
              Sim
            </th>
          </tr>
        </thead>
        <tbody>
          {FIELDS.map(({ key, label, getValue }) => {
            const f = featureMap.get(key);
            const valA = getValue(a) ?? '—';
            const valB = getValue(b) ?? '—';
            const sim = f?.sim ?? 0;
            const applicable = f?.applicable ?? false;

            return (
              <tr
                key={key}
                className="bg-surface-soft rounded"
              >
                <td className="py-1.5 px-2 text-xs text-muted font-medium rounded-l">{label}</td>
                <td className="py-1.5 px-2 text-xs text-body-strong max-w-[140px] truncate">
                  {valA}
                </td>
                <td className="py-1.5 px-1 text-center">
                  {applicable ? (
                    matchIcon(sim)
                  ) : (
                    <MinusCircle size={14} className="text-muted-soft" />
                  )}
                </td>
                <td className="py-1.5 px-2 text-xs text-body-strong max-w-[140px] truncate">
                  {valB}
                </td>
                <td className="py-1.5 px-2 rounded-r text-right">
                  {applicable ? (
                    <span className={`text-xs font-mono ${matchClass(sim, applicable)}`}>
                      {Math.round(sim * 100)}%
                    </span>
                  ) : (
                    <span className="text-xs text-muted-soft font-mono">n/a</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {/* Field detail notes */}
      {features.filter((f) => f.applicable && f.detail).length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {features
            .filter((f) => f.applicable && f.detail)
            .map((f) => (
              <span
                key={f.field}
                className="text-[10px] bg-surface-card border border-hairline text-muted px-2 py-0.5 rounded-full"
              >
                {f.field}: {f.detail}
              </span>
            ))}
        </div>
      )}
    </div>
  );
}
