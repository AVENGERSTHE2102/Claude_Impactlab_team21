/**
 * Blocking / candidate generation: cuts the population (2,500+) down to a few
 * dozen plausible candidates cheaply, BEFORE any expensive scoring or LLM call.
 *
 * Strategy: every record carries a set of coarse `blocking_keys` derived from
 * whatever fields are present. Two records are candidates if their key sets
 * overlap on ANY key. Because keys come from independent fields, a record blank
 * on name still blocks on zone+age+appearance — missingness never excludes a
 * true match. Candidates are ranked by number of overlapping keys and capped.
 */

import type { Person } from '../types2';
import { ageBandOrd, MAX_CANDIDATES } from '../config2';
import { phoneticKey, phoneticKeyAlt } from './phonetics';
import { resolveLandmark } from '../gazetteer';

/** Compute the coarse blocking keys for a person from its present fields.
 *  Used by the seed script and the live ingest pipeline so keys are consistent. */
export function computeBlockingKeys(p: {
  name_dmeta?: string | null;
  name_dmeta_alt?: string | null;
  mobile_last4?: string | null;
  zone_id?: number | null;
  adjacent_zones?: number[] | null;
  age_band_ord?: number | null;
  gender?: string | null;
  language?: string | null;
  appearance_tags?: { garment_color?: string[]; garment_type?: string[]; accessories?: string[] } | null;
}): string[] {
  const keys = new Set<string>();

  for (const tok of (p.name_dmeta || '').split(/\s+/)) if (tok) keys.add(`dm:${tok}`);
  for (const tok of (p.name_dmeta_alt || '').split(/\s+/)) if (tok) keys.add(`dm:${tok}`);

  if (p.mobile_last4) keys.add(`m4:${p.mobile_last4}`);

  if (p.zone_id != null && p.zone_id >= 0) {
    keys.add(`zone:${p.zone_id}`);
    for (const z of p.adjacent_zones || []) keys.add(`zone:${z}`);
  }

  if (p.age_band_ord != null) {
    keys.add(`ab:${p.age_band_ord}`);
    if (p.age_band_ord > 0) keys.add(`ab:${p.age_band_ord - 1}`);
    if (p.age_band_ord < 6) keys.add(`ab:${p.age_band_ord + 1}`);
  }

  if (p.gender && p.gender !== 'Unknown') keys.add(`g:${p.gender}`);
  if (p.language) keys.add(`lang:${p.language.toLowerCase()}`);

  for (const c of p.appearance_tags?.garment_color || []) keys.add(`app:${c.toLowerCase()}`);
  for (const t of p.appearance_tags?.garment_type || []) keys.add(`app:${t.toLowerCase()}`);
  for (const a of p.appearance_tags?.accessories || []) keys.add(`app:${a.toLowerCase()}`);

  return [...keys];
}

/** Helper used by seed/ingest to derive the geo fields for a raw last-seen string. */
export function geoForLastSeen(lastSeen: string | null | undefined) {
  const r = resolveLandmark(lastSeen);
  return {
    zone_id: r?.zone_id ?? null,
    cluster: r?.cluster ?? null,
    lon: r?.lon ?? null,
    lat: r?.lat ?? null,
    adjacent_zones: r?.adjacent_zones ?? [],
  };
}

/** Helper used by seed/ingest to derive name keys. */
export function nameKeys(nameNorm: string | null) {
  return {
    name_dmeta: nameNorm ? phoneticKey(nameNorm) : null,
    name_dmeta_alt: nameNorm ? phoneticKeyAlt(nameNorm) : null,
  };
}

export function ageOrd(band: string | null | undefined) {
  return ageBandOrd(band);
}

export interface BlockedCandidate {
  person: Person;
  block_reason: string[];
  overlap: number;
}

/** Generate candidate matches for a query against a pool (pure, in-memory). */
export function generateCandidates(query: Person, pool: Person[]): BlockedCandidate[] {
  const qkeys = new Set(query.blocking_keys || []);
  if (qkeys.size === 0) return [];

  const out: BlockedCandidate[] = [];
  for (const cand of pool) {
    if (cand.id === query.id) continue;
    if (cand.report_id === query.report_id) continue;
    if (cand.status === 'REUNITED' || cand.status === 'CLOSED') continue;

    const reasons: string[] = [];
    for (const k of cand.blocking_keys || []) if (qkeys.has(k)) reasons.push(k);
    if (reasons.length === 0) continue;

    out.push({ person: cand, block_reason: reasons, overlap: reasons.length });
  }

  out.sort((a, b) => {
    const aLiveOpposite = a.person.channel !== 'seed' && a.person.role !== query.role ? 1 : 0;
    const bLiveOpposite = b.person.channel !== 'seed' && b.person.role !== query.role ? 1 : 0;
    if (aLiveOpposite !== bLiveOpposite) return bLiveOpposite - aLiveOpposite;
    const aOpposite = a.person.role !== query.role ? 1 : 0;
    const bOpposite = b.person.role !== query.role ? 1 : 0;
    if (aOpposite !== bOpposite) return bOpposite - aOpposite;
    return b.overlap - a.overlap;
  });
  return out.slice(0, MAX_CANDIDATES);
}
