/**
 * Matching orchestrator. Ties blocking → features → fusion → (Claude) adjudication
 * → persistence → auto-merge/notify into one call: runMatch(personId).
 *
 * Also exports matchDeterministic() — the no-LLM path used for batch accuracy
 * evaluation against the dataset's ground-truth duplicates.
 */

import type {
  Person, Candidate, ScoredCandidate, ConfirmedMatch, FusionResult,
} from '../types2';
import { generateCandidates } from './blocking';
import { extractFeatures } from './features';
import { fuse } from './fuse';
import { getMatcher } from './matcher';
import * as store from '../store2';
import { resolveLandmark } from '../gazetteer';

export interface DeterministicMatch {
  person: Person;
  fusion: FusionResult;
  block_reason: string[];
}

/** Pure, no-network scoring of a query against a pool. */
export function matchDeterministic(query: Person, pool: Person[]): DeterministicMatch[] {
  const blocked = generateCandidates(query, pool);
  const scored = blocked.map((b) => ({
    person: b.person,
    block_reason: b.block_reason,
    fusion: promoteLiveOppositeRoleReview(query, b.person, fuse(extractFeatures(query, b.person))),
  }));
  scored.sort((a, b) => b.fusion.score - a.fusion.score);
  return scored;
}

function promoteLiveOppositeRoleReview(query: Person, candidate: Person, fusion: FusionResult): FusionResult {
  if (fusion.band !== 'IGNORE') return fusion;
  if (query.role === candidate.role) return fusion;
  if (query.channel === 'seed' || candidate.channel === 'seed') return fusion;

  const tq = Date.parse(query.reported_at);
  const tc = Date.parse(candidate.reported_at);
  if (!Number.isFinite(tq) || !Number.isFinite(tc)) return fusion;
  const hoursApart = Math.abs(tq - tc) / 3.6e6;
  if (hoursApart > 24) return fusion;

  const feature = (name: string) => fusion.features.find((f) => f.field === name);
  const age = feature('age_band');
  const gender = feature('gender');
  const location = feature('last_seen');
  const appearance = feature('appearance');

  const sameAge = !!age?.applicable && age.sim >= 0.85;
  const compatibleGender = !gender?.applicable || gender.sim >= 1;
  const nearby = !!location?.applicable && location.sim >= 0.6;
  const someAppearance = !!appearance?.applicable && appearance.sim >= 0.2;

  if (sameAge && compatibleGender && nearby && someAppearance && fusion.score >= 0.38) {
    return {
      ...fusion,
      score: Math.max(fusion.score, 0.56),
      band: 'REVIEW',
      error_margin: Math.max(fusion.error_margin, 0.2),
      features: fusion.features.map((f) =>
        f.field === 'appearance'
          ? { ...f, detail: `${f.detail ?? 'appearance overlap'}; live LOST/FOUND situational review` }
          : f,
      ),
    };
  }

  return fusion;
}

export interface RunMatchOptions {
  adjudicate?: boolean;   // call the LLM matcher on top candidates (default true)
  topAdjudicate?: number; // how many top candidates to adjudicate (default 5)
  persist?: boolean;      // write candidates/matches to the store (default true)
  autoMerge?: boolean;    // create confirmed matches for AUTO_MERGE band (default true)
}

/** Full match run for one person against the live population. */
export async function runMatch(personId: string, opts: RunMatchOptions = {}): Promise<ScoredCandidate[]> {
  const { adjudicate = true, topAdjudicate = 5, persist = true, autoMerge = true } = opts;

  const query = store.getPerson(personId);
  if (!query) throw new Error(`person not found: ${personId}`);
  const pool = store.allPersons();

  const scored = matchDeterministic(query, pool);
  const matcher = getMatcher();
  const now = new Date().toISOString();
  const out: ScoredCandidate[] = [];

  // adjudicate the strongest candidates that are at least REVIEW-worthy
  const toAdjudicate = scored.filter((s) => s.fusion.band !== 'IGNORE').slice(0, topAdjudicate);
  const adjudicatedIds = new Set(toAdjudicate.map((s) => s.person.id));

  for (const s of scored) {
    let fusion = s.fusion;
    let adjudication = null as Candidate['adjudication'];
    let decided_by: string | null = null;
    const decision: Candidate['decision'] = null;

    if (adjudicate && adjudicatedIds.has(s.person.id)) {
      try {
        const a = await matcher.adjudicate({
          query, candidate: s.person, features: s.fusion.features, fusedScore: s.fusion.score,
        });
        adjudication = a;
        decided_by = a.matcher_id;
        // fold the matcher's uncertainty back into the band
        fusion = fuse(s.fusion.features, 1 - a.confidence);
        if (!a.is_same_person && fusion.band === 'AUTO_MERGE') fusion = { ...fusion, band: 'REVIEW' };
      } catch (e) {
        adjudication = {
          is_same_person: fusion.score >= 0.7, confidence: fusion.score,
          agreeing_fields: [], conflicting_fields: [],
          reasoning: `Adjudicator unavailable (${(e as Error).message}); used heuristic score.`,
          matcher_id: 'fallback',
        };
      }
    }

    const cand: Candidate = {
      id: store.uid(),
      query_id: query.id,
      candidate_id: s.person.id,
      block_reason: s.block_reason,
      fusion,
      adjudication,
      decided_by,
      decision,
      created_at: now,
    };
    out.push({ ...cand, query, candidate: s.person });
  }

  if (persist) {
    store.replaceCandidatesForQuery(query.id, out.map(stripScored));
    store.audit({
      actor: 'system', action: 'MATCH_RUN', entity: 'person', entity_id: query.id,
      detail: { candidates: out.length, adjudicated: toAdjudicate.length, top: out[0]?.fusion.score ?? 0 },
    });
  }

  if (autoMerge) {
    for (const c of out) {
      if (c.fusion.band === 'AUTO_MERGE' && (!c.adjudication || c.adjudication.is_same_person)) {
        confirmMatch(query, c, 'auto');
      }
    }
  }

  return out;
}

function stripScored(c: ScoredCandidate): Candidate {
  const { query: _q, candidate: _c, ...rest } = c;
  return rest;
}

/** Create a confirmed match + audit + notify both reporters via the outbox. */
export function confirmMatch(
  query: Person,
  c: Candidate,
  method: ConfirmedMatch['method'],
  confirmedBy: string | null = null
): ConfirmedMatch {
  const match: ConfirmedMatch = {
    id: store.uid(),
    person_a: query.id,
    person_b: c.candidate_id,
    confidence: c.adjudication?.confidence ?? c.fusion.score,
    method,
    evidence: { features: c.fusion.features, adjudication: c.adjudication },
    confirmed_by: confirmedBy,
    created_at: new Date().toISOString(),
  };
  store.addMatch(match);
  store.updatePerson(query.id, { status: 'MATCHED' });
  store.updatePerson(c.candidate_id, { status: 'MATCHED' });
  store.updateCandidate(c.id, { decision: 'SAME', decided_by: confirmedBy ?? method });
  store.audit({
    actor: confirmedBy ?? method, action: method === 'auto' ? 'AUTO_MERGE' : 'DECIDE',
    entity: 'match', entity_id: match.id,
    detail: { person_a: query.id, person_b: c.candidate_id, confidence: match.confidence },
  });

  // notify both reporters (best-effort, via durable outbox)
  notifyMatch(query, c);
  return match;
}

/** A handle is sendable only if it looks like a phone/chat id (has digits). */
function sendableHandle(h: string | null | undefined): string | null {
  return h && /\d{6,}/.test(h) ? h : null;
}

function notifyMatch(query: Person, c: Candidate) {
  const other = store.getPerson(c.candidate_id);
  const where = resolveLandmark(other?.last_seen_raw)?.name || other?.last_seen_raw || 'a help center';
  const msg = `JeevSamveda Setu: A possible match was found for your report. Please proceed to the nearest help center near ${where}. Ref: ${c.id.slice(0, 8)}.`;
  // Resolve real contact handles from the underlying reports (seed rows have no
  // report/handle → they are skipped, so historical data never gets spammed).
  const notified: string[] = [];
  const qh = sendableHandle(store.getReport(query.report_id)?.from_handle);
  const oh = other ? sendableHandle(store.getReport(other.report_id)?.from_handle) : null;
  if (qh) { store.enqueueOutbox('whatsapp', qh, msg); notified.push(qh); }
  if (oh && oh !== qh) { store.enqueueOutbox('whatsapp', oh, msg); notified.push(oh); }
  store.audit({
    actor: 'system', action: 'NOTIFY', entity: 'match', entity_id: c.id,
    detail: { notified },
  });
}
