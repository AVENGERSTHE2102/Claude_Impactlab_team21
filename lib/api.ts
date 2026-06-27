/**
 * JeevSamveda Setu v2 — typed fetch helpers.
 * All URLs are relative so they work in both client and server components.
 */

import type {
  Person,
  ScoredCandidate,
  ReportRecord,
  AuditEntry,
} from '@/lib/types2';

// ---------------------------------------------------------------------------
// Response shapes
// ---------------------------------------------------------------------------

export interface StatsResponse {
  persons: number;
  seeded: number;
  runtime_persons: number;
  reports: number;
  candidates: number;
  review_open: number;
  auto_merges: number;
  matches: number;
  outbox_pending: number;
  ingest_pending: number;
}

export interface ReportsResponse {
  reports: ReportRecord[];
  persons: Person[];
}

export interface CreateReportBody {
  text?: string;
  audioBase64?: string;
  mimeType?: string;
  imageBase64?: string;
  imageMimeType?: string;
  intent?: 'LOST' | 'FOUND';
  channel?: string;
  from_handle?: string;
  consent?: boolean;
}

export interface CreateReportResponse {
  report: ReportRecord;
  person: Person;
  candidates: ScoredCandidate[];
}

export interface ReviewResponse {
  candidates: ScoredCandidate[];
  findings: Array<{ report: ReportRecord; person: Person | null }>;
}

export interface RunMatchResponse {
  candidates: ScoredCandidate[];
}

export interface DecideBody {
  decision: 'SAME' | 'DIFFERENT' | 'UNSURE';
  operator: string;
}

export interface CaseResponse {
  person: Person;
  report: ReportRecord | null;
  candidates: ScoredCandidate[];
  audit: AuditEntry[];
}

export interface BroadcastBody {
  person_id?: string;
  zone_id?: number;
  last_seen?: string;
  message: string;
}

export interface BroadcastResponse {
  zones: number[];
  recipients: number;
  queued: number;
}

export interface AuditResponse {
  audit: AuditEntry[];
}

export interface GeoZone {
  id: number;
  name: string;
  lon: number;
  lat: number;
}

export interface GeoLandmark {
  name: string;
  lon: number;
  lat: number;
  cluster: string;
}

export interface GeoPolice {
  name: string;
  lon: number;
  lat: number;
}

export interface GeoChokepoint {
  name: string;
  lon: number;
  lat: number;
}

export interface GeoResponse {
  zones: GeoZone[];
  landmarks: GeoLandmark[];
  police: GeoPolice[];
  chokepoints: GeoChokepoint[];
}

export interface WaStatusResponse {
  connected: boolean;
  qr: string | null;
  updated_at: string | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init });
  if (!res.ok) {
    throw new Error(`API ${init?.method ?? 'GET'} ${url} → ${res.status}`);
  }
  return res.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Exported fetch helpers
// ---------------------------------------------------------------------------

export function getStats(): Promise<StatsResponse> {
  return apiFetch<StatsResponse>('/api/v2/stats');
}

export function getReports(): Promise<ReportsResponse> {
  return apiFetch<ReportsResponse>('/api/v2/reports');
}

export function createReport(body: CreateReportBody): Promise<CreateReportResponse> {
  return apiFetch<CreateReportResponse>('/api/v2/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function getReview(): Promise<ReviewResponse> {
  return apiFetch<ReviewResponse>('/api/v2/review');
}

export function runMatch(person_id: string): Promise<RunMatchResponse> {
  return apiFetch<RunMatchResponse>('/api/v2/match/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ person_id }),
  });
}

export function decide(
  id: string,
  decision: 'SAME' | 'DIFFERENT' | 'UNSURE',
  operator: string,
): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(`/api/v2/match/${id}/decide`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, operator } satisfies DecideBody),
  });
}

export function getCase(id: string): Promise<CaseResponse> {
  return apiFetch<CaseResponse>(`/api/v2/case/${id}`);
}

export function broadcast(body: BroadcastBody): Promise<BroadcastResponse> {
  return apiFetch<BroadcastResponse>('/api/v2/broadcast', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function getAudit(): Promise<AuditResponse> {
  return apiFetch<AuditResponse>('/api/v2/audit');
}

export function getGeo(): Promise<GeoResponse> {
  return apiFetch<GeoResponse>('/api/v2/geo');
}

export function getWaStatus(): Promise<WaStatusResponse> {
  return apiFetch<WaStatusResponse>('/api/v2/wa/status');
}
