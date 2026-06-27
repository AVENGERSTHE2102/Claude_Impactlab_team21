/**
 * File-backed data store for v2 ("Setu").
 *
 * Why a file store and not Supabase for the demo: it runs end-to-end with only
 * an ANTHROPIC_API_KEY (no DB migration on hackathon day), it's deterministic,
 * and it ships the seeded 2,500-record population as a single JSON. The Supabase
 * schema for the production path is in supabase/schema_v2.sql.
 *
 * Layout (lib/data/):
 *   persons.seed.json  — generated baseline population (read-only)
 *   runtime.json       — everything created at runtime (writable)
 *
 * In the Next dev/server process these live in module memory; mutations are
 * flushed to runtime.json so they survive restarts.
 */

import fs from 'fs';
import path from 'path';
import type {
  Person, ReportRecord, Candidate, ConfirmedMatch, AuditEntry,
} from './types2';

const DATA_DIR = path.join(process.cwd(), 'lib', 'data');
const SEED_FILE = path.join(DATA_DIR, 'persons.seed.json');
const RUNTIME_FILE = path.join(DATA_DIR, 'runtime.json');

interface OutboxItem {
  id: string; provider: string; to: string; body: { text: string };
  state: 'PENDING' | 'SENT' | 'FAILED'; attempts: number; created_at: string;
}
interface IngestItem {
  id: string; payload: Record<string, unknown>;
  state: 'PENDING' | 'DONE' | 'ERROR'; attempts: number; created_at: string;
}
interface BroadcastRecipient {
  id: string; zone_id: number; handle: string; role: string; opted_in: boolean;
}
export interface WaRuntimeStatus {
  connected: boolean;
  qr: string | null;
  updated_at: string | null;
}

interface RuntimeData {
  persons: Person[];
  reports: ReportRecord[];
  candidates: Candidate[];
  matches: ConfirmedMatch[];
  audit: AuditEntry[];
  outbox: OutboxItem[];
  ingest: IngestItem[];
  recipients: BroadcastRecipient[];
  waStatus: WaRuntimeStatus;
}

const empty: RuntimeData = {
  persons: [],
  reports: [],
  candidates: [],
  matches: [],
  audit: [],
  outbox: [],
  ingest: [],
  recipients: [],
  waStatus: { connected: false, qr: null, updated_at: null },
};

let seedPersons: Person[] | null = null;
let runtime: RuntimeData | null = null;
let auditSeq = 1;

function loadSeed(): Person[] {
  if (seedPersons) return seedPersons;
  try {
    seedPersons = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8')) as Person[];
  } catch {
    seedPersons = [];
  }
  return seedPersons;
}

function loadRuntime(): RuntimeData {
  if (runtime) return runtime;
  try {
    runtime = { ...empty, ...(JSON.parse(fs.readFileSync(RUNTIME_FILE, 'utf8')) as Partial<RuntimeData>) };
  } catch {
    runtime = JSON.parse(JSON.stringify(empty));
  }
  auditSeq = (runtime!.audit.at(-1)?.id ?? 0) + 1;
  return runtime!;
}

function persist() {
  if (!runtime) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(RUNTIME_FILE, JSON.stringify(runtime, null, 0));
  } catch (e) {
    // best-effort; demo continues from memory even if disk is read-only
    console.error('store2 persist failed:', (e as Error).message);
  }
}

function uid(): string {
  // randomUUID is available in node 19+ / edge runtime
  return (globalThis.crypto?.randomUUID?.() ?? `id_${Date.now()}_${Math.floor(Math.random() * 1e9)}`);
}

// ---------------------------------------------------------------------------
// Persons
// ---------------------------------------------------------------------------

export function allPersons(): Person[] {
  return [...loadSeed(), ...loadRuntime().persons];
}

export function getPerson(id: string): Person | undefined {
  return allPersons().find((p) => p.id === id);
}

export function addPerson(p: Person): Person {
  loadRuntime().persons.push(p);
  persist();
  return p;
}

export function updatePerson(id: string, patch: Partial<Person>): void {
  const rt = loadRuntime();
  const r = rt.persons.find((p) => p.id === id);
  if (r) { Object.assign(r, patch); persist(); return; }
  // patching a seed person: shadow it into runtime
  const seed = loadSeed().find((p) => p.id === id);
  if (seed) { rt.persons.push({ ...seed, ...patch }); persist(); }
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

export function addReport(r: ReportRecord): ReportRecord {
  loadRuntime().reports.push(r);
  persist();
  return r;
}
export function updateReport(id: string, patch: Partial<ReportRecord>): void {
  const r = loadRuntime().reports.find((x) => x.id === id);
  if (r) { Object.assign(r, patch); persist(); }
}
export function getReport(id: string): ReportRecord | undefined {
  return loadRuntime().reports.find((r) => r.id === id);
}
export function allReports(): ReportRecord[] {
  return loadRuntime().reports;
}

// ---------------------------------------------------------------------------
// Candidates
// ---------------------------------------------------------------------------

export function replaceCandidatesForQuery(queryId: string, cands: Candidate[]): void {
  const rt = loadRuntime();
  rt.candidates = rt.candidates.filter((c) => c.query_id !== queryId);
  rt.candidates.push(...cands);
  persist();
}
export function getCandidate(id: string): Candidate | undefined {
  return loadRuntime().candidates.find((c) => c.id === id);
}
export function getCandidatesForQuery(queryId: string): Candidate[] {
  return loadRuntime().candidates.filter((c) => c.query_id === queryId);
}
export function reviewQueue(): Candidate[] {
  return loadRuntime().candidates
    .filter((c) => c.fusion.band === 'REVIEW' && c.decision == null)
    .sort((a, b) => b.fusion.score - a.fusion.score);
}
export function allCandidates(): Candidate[] {
  return loadRuntime().candidates;
}
export function updateCandidate(id: string, patch: Partial<Candidate>): void {
  const c = loadRuntime().candidates.find((x) => x.id === id);
  if (c) { Object.assign(c, patch); persist(); }
}

// ---------------------------------------------------------------------------
// Matches
// ---------------------------------------------------------------------------

export function addMatch(m: ConfirmedMatch): ConfirmedMatch {
  loadRuntime().matches.push(m);
  persist();
  return m;
}
export function allMatches(): ConfirmedMatch[] {
  return loadRuntime().matches;
}

// ---------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------

export function audit(entry: Omit<AuditEntry, 'id' | 'created_at'>): void {
  loadRuntime().audit.push({ ...entry, id: auditSeq++, created_at: new Date().toISOString() });
  persist();
}
export function allAudit(): AuditEntry[] {
  return loadRuntime().audit;
}

// ---------------------------------------------------------------------------
// Outbox + ingest queue (durable offline buffers)
// ---------------------------------------------------------------------------

export function enqueueOutbox(provider: string, to: string, text: string): OutboxItem {
  const item: OutboxItem = { id: uid(), provider, to, body: { text }, state: 'PENDING', attempts: 0, created_at: new Date().toISOString() };
  loadRuntime().outbox.push(item);
  persist();
  return item;
}
export function pendingOutbox(): OutboxItem[] {
  return loadRuntime().outbox.filter((o) => o.state === 'PENDING');
}
export function markOutbox(id: string, state: OutboxItem['state']): void {
  const o = loadRuntime().outbox.find((x) => x.id === id);
  if (o) { o.state = state; o.attempts++; persist(); }
}
export function allOutbox(): OutboxItem[] { return loadRuntime().outbox; }

// ---------------------------------------------------------------------------
// WhatsApp provider status
// ---------------------------------------------------------------------------

export function getWaRuntimeStatus(): WaRuntimeStatus {
  const st = loadRuntime().waStatus ?? empty.waStatus;
  return { connected: st.connected, qr: st.qr ?? null, updated_at: st.updated_at ?? null };
}

export function updateWaRuntimeStatus(patch: Partial<WaRuntimeStatus>): WaRuntimeStatus {
  const rt = loadRuntime();
  rt.waStatus = {
    connected: patch.connected ?? rt.waStatus?.connected ?? false,
    qr: 'qr' in patch ? (patch.qr ?? null) : (rt.waStatus?.qr ?? null),
    updated_at: patch.updated_at ?? new Date().toISOString(),
  };
  persist();
  return rt.waStatus;
}

export function enqueueIngest(payload: Record<string, unknown>): IngestItem {
  const item: IngestItem = { id: uid(), payload, state: 'PENDING', attempts: 0, created_at: new Date().toISOString() };
  loadRuntime().ingest.push(item);
  persist();
  return item;
}
export function pendingIngest(): IngestItem[] {
  return loadRuntime().ingest.filter((i) => i.state === 'PENDING');
}
export function markIngest(id: string, state: IngestItem['state']): void {
  const i = loadRuntime().ingest.find((x) => x.id === id);
  if (i) { i.state = state; i.attempts++; persist(); }
}

// ---------------------------------------------------------------------------
// Broadcast recipients (consent-gated)
// ---------------------------------------------------------------------------

export function recipientsForZones(zoneIds: number[]): BroadcastRecipient[] {
  return loadRuntime().recipients.filter((r) => r.opted_in && zoneIds.includes(r.zone_id));
}
export function addRecipient(zone_id: number, handle: string, role: string): void {
  loadRuntime().recipients.push({ id: uid(), zone_id, handle, role, opted_in: true });
  persist();
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

export function stats() {
  const persons = allPersons();
  const rt = loadRuntime();
  return {
    persons: persons.length,
    seeded: loadSeed().length,
    runtime_persons: rt.persons.length,
    reports: rt.reports.length,
    candidates: rt.candidates.length,
    review_open: rt.candidates.filter((c) => c.fusion.band === 'REVIEW' && c.decision == null).length,
    auto_merges: rt.candidates.filter((c) => c.fusion.band === 'AUTO_MERGE').length,
    matches: rt.matches.length,
    outbox_pending: rt.outbox.filter((o) => o.state === 'PENDING').length,
    ingest_pending: rt.ingest.filter((i) => i.state === 'PENDING').length,
  };
}

export const PATHS = { DATA_DIR, SEED_FILE, RUNTIME_FILE };
export { uid };
