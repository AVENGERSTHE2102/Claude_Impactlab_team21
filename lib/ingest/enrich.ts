/**
 * Enrichment helpers: attach the full Person records to raw Candidate rows so
 * that API consumers (and the UI) never have to do a second lookup.
 */

import type { Candidate, ScoredCandidate } from '../types2';
import { getPerson } from '../store2';

/** Attach query + candidate Person records to a raw Candidate.
 *  Returns null if either person has been removed from the store (should be rare). */
export function enrichCandidate(c: Candidate): ScoredCandidate | null {
  const query = getPerson(c.query_id);
  const candidate = getPerson(c.candidate_id);
  if (!query || !candidate) return null;
  return { ...c, query, candidate };
}

/** Bulk enrich — filters out any that resolve to null. */
export function enrichMany(cands: Candidate[]): ScoredCandidate[] {
  return cands.map(enrichCandidate).filter((x): x is ScoredCandidate => x !== null);
}
