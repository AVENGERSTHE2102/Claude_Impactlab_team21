---
id: pattern-001
category: general
language: typescript
score: 50
tags: [typescript]
---

## 컨텍스트
파일: types.ts (Write 완료)

## 핵심 코드
```typescript
export type Severity = 'RED' | 'AMBER' | 'GREEN';
export type CaseStatus = 'OPEN' | 'IN_PROGRESS' | 'REUNITED' | 'ESCALATED';
export type PersonCategory = 'CHILD' | 'ELDERLY' | 'ADULT' | 'WOMAN_IN_DISTRESS' | 'MEDICAL';
export type GroupStatus = 'ACTIVE' | 'FRAGMENTED' | 'REUNITED';

export interface Group {
  id: string;
  group_code: string;
  primary_language: string;
  member_count: number;
  children_count: number;
  elderly_count: number;
  contact_name: string | null;
  contact_phone: string | null;
  reunion_node: string;
  status: GroupStatus;
  created_at: string;
}

export interface Case {
  id: string;
  case_number: string;
  group_code: string | null;
  person_name: string | null;
  person_category: PersonCategory;
  severity: Severity;
  severity_reason: string | null;
  reported_language: string | null;
  raw_description: string;
  family_description: string | null;
  last_known_location: string | null;
  reunion_node: string;
  message_to_person: string | null;
  status: CaseStatus;
  volunteer_name: string | null;
  found_at_node: string | null;
  separated_at: string;
  reunited_at: string | null;
  created_at: string;
}

export interface ReunionNode {
  id: number;
  node_id: string;
  display_name: string;
  zone: string;
  languages: string[];
  active: boolean;
}

```

## 태그
- typescript