---
id: pattern-008
category: db
language: typescript
score: 50
tags: [db, typescript]
---

## 컨텍스트
파일: types.ts (Write 완료)

## 핵심 코드
```typescript
// BANDHU MESH simulation — core types for the offline field-mesh engine.
// Pure data; no React, no DOM. The engine is deterministic given a seed.

import type { PersonCategory, Severity } from '@/lib/types';

export type NodeRole = 'WRISTBAND' | 'BADGE' | 'BEACON';

export type PacketType = 'SEPARATION_ALERT' | 'ALERT_ACK';

export interface SimNode {
  id: number;
  x: number; // metres
  y: number; // metres
  vx: number; // metres/tick
  vy: number;
  podId: number; // -1 for beacons
  role: NodeRole;
  category: PersonCategory; // used to derive severity when this person is the lost one
  isParent: boolean; // pod leader / badge holder = the alert destination
  alive: boolean; // false => offline/removed (failure-tolerance modelling)
  beaconCode?: string; // set when role === 'BEACON'
}

export interface Packet {
  id: string; // unique message instance: `${srcPodId}:${seq}`
  type: PacketType;
  srcNodeId: number;
  srcPodId: number;
  seq: number;
  ttl: number;
  hop: number;
  originTick: number;
  destNodeId: number; // parent/badge node id
  lastKnownBeacon: string | null;
  category: PersonCategory;
}

export interface SimConfig {
  seed: number;
  /** Side length of the square field, in metres. */
  area: number;
  /** Number of people-nodes (excludes beacon poles). */
  nodeCount: number;
  /** Members per family pod. */
  podSize: number;
  /** Fraction (0..1) of people-nodes that are offline/removed. */
  failureRate: number;
  /** Hop limit for flooded alerts. */
  ttl: number;
  /** RSSI (dBm) above which two nodes are considered in radio range. */
```

## 태그
- db
- typescript