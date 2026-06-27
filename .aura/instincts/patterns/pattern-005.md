---
id: pattern-005
category: api
language: typescript
score: 50
tags: [api, typescript]
---

## 컨텍스트
파일: case-card.tsx (Write 완료)

## 핵심 코드
```typescript
'use client';

import { Case } from '@/lib/types';
import { SeverityBadge } from './severity-badge';
import { useState } from 'react';

export function CaseCard({ case: c, onReunited }: { case: Case; onReunited: () => void }) {
  const [loading, setLoading] = useState(false);

  const handleReunite = async () => {
    if (!confirm('Mark this person as REUNITED with their family?')) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/cases/${c.id}/reunite`, { method: 'PATCH' });
      if (res.ok) onReunited();
    } finally {
      setLoading(false);
    }
  };

  const borderColor = {
    RED: 'border-l-red-500',
    AMBER: 'border-l-yellow-500',
    GREEN: 'border-l-green-500',
  }[c.severity];

  const timeSince = () => {
    const diff = Date.now() - new Date(c.separated_at).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ${mins % 60}m ago`;
  };

  return (
    <div className={`bg-white rounded-lg border-l-4 ${borderColor} border border-gray-200 p-4 shadow-sm`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="font-mono text-sm font-semibold text-gray-700">{c.case_number}</span>
            <SeverityBadge severity={c.severity} />
            {c.status === 'REUNITED' && (
              <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">
                ✅ Reunited
              </span>
            )}
          </div>

          <p className="text-sm font-medium text-gray-900">
            {c.person_name || 'Name unknown'} · {c.person_category} · {c.reported_language}
          </p>
```

## 태그
- api
- typescript