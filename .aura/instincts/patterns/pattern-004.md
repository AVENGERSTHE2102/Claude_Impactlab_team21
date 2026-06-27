---
id: pattern-004
category: ui
language: typescript
score: 50
tags: [ui, typescript]
---

## 컨텍스트
파일: severity-badge.tsx (Write 완료)

## 핵심 코드
```typescript
import { Severity } from '@/lib/types';

const config: Record<Severity, { label: string; className: string }> = {
  RED: {
    label: '🔴 RED — Critical',
    className: 'bg-red-100 text-red-800 border border-red-300 font-bold',
  },
  AMBER: {
    label: '🟡 AMBER — Moderate',
    className: 'bg-yellow-100 text-yellow-800 border border-yellow-300 font-semibold',
  },
  GREEN: {
    label: '🟢 GREEN — Low',
    className: 'bg-green-100 text-green-800 border border-green-300',
  },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { label, className } = config[severity];
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs ${className}`}>
      {label}
    </span>
  );
}

```

## 태그
- ui
- typescript