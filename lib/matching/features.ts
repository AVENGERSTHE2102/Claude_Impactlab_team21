/**
 * Per-field similarity features for a candidate pair.
 *
 * THE CORE PRINCIPLE: each feature reports `applicable`. When either side is
 * missing the feature is dropped from fusion entirely — a blank field is an
 * UNKNOWN, never a mismatch. This is what lets the engine link the 15%-unnamed,
 * 20%-no-mobile, vague-appearance records that defeat exact-match systems.
 */

import type { Person, FieldFeature, AppearanceTags } from '../types2';
import { nameSimilarity, phoneticEqual } from './phonetics';
import { languageFamily, TIME_TAU_HOURS } from '../config2';
import { haversineKm, zonesAdjacent } from '../gazetteer';

function feat(field: string, sim: number, applicable: boolean, detail?: string): FieldFeature {
  return { field, sim: Math.max(0, Math.min(1, sim)), applicable, detail };
}

// --- appearance: canonical tag set → Jaccard ------------------------------

function tagTokens(t: AppearanceTags | null | undefined): Set<string> {
  const out = new Set<string>();
  if (!t) return out;
  const add = (prefix: string, vals?: string[] | string) => {
    if (!vals) return;
    const arr = Array.isArray(vals) ? vals : [vals];
    for (const v of arr) if (v) out.add(`${prefix}:${String(v).toLowerCase().trim()}`);
  };
  add('color', t.garment_color);
  add('type', t.garment_type);
  add('acc', t.accessories);
  add('build', t.build);
  add('height', t.height);
  add('hair', t.hair);
  add('comp', t.complexion);
  add('dist', t.distinguishing);
  return out;
}

function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function appearanceFeature(q: Person, c: Person): FieldFeature {
  // Prefer embeddings when both present; otherwise canonical tag overlap.
  if (q.appearance_vec && c.appearance_vec && q.appearance_vec.length === c.appearance_vec.length) {
    const cos = (cosine(q.appearance_vec, c.appearance_vec) + 1) / 2; // map [-1,1]→[0,1]
    return feat('appearance', cos, true, 'embedding cosine');
  }
  const qt = tagTokens(q.appearance_tags);
  const ct = tagTokens(c.appearance_tags);
  if (qt.size === 0 || ct.size === 0) return feat('appearance', 0, false);
  let inter = 0;
  for (const t of qt) if (ct.has(t)) inter++;
  const union = new Set([...qt, ...ct]).size;
  const jaccard = union === 0 ? 0 : inter / union;
  // soften: shared salient cues matter even amid noise → blend jaccard with overlap ratio
  const overlapRatio = inter / Math.min(qt.size, ct.size);
  const sim = 0.5 * jaccard + 0.5 * overlapRatio;
  return feat('appearance', sim, true, `${inter} shared cue${inter === 1 ? '' : 's'}`);
}

// --- location -------------------------------------------------------------

function lastSeenFeature(q: Person, c: Person): FieldFeature {
  if (q.zone_id == null || c.zone_id == null) return feat('last_seen', 0, false);
  if (q.zone_id === c.zone_id) return feat('last_seen', 1, true, 'same zone');
  if (zonesAdjacent(q.zone_id, c.zone_id)) return feat('last_seen', 0.6, true, 'adjacent zone');
  if (q.cluster && c.cluster && q.cluster === c.cluster) return feat('last_seen', 0.3, true, `same area (${q.cluster})`);
  // different cluster (e.g. Nashik vs Trimbakeshwar, 28 km) → distance decay
  if (q.lon != null && q.lat != null && c.lon != null && c.lat != null) {
    const km = haversineKm(q.lon, q.lat, c.lon, c.lat);
    const sim = Math.exp(-km / 8); // ~0.03 at 28 km
    return feat('last_seen', sim, true, `${km.toFixed(1)} km apart`);
  }
  return feat('last_seen', 0.1, true, 'different area');
}

// --- name -----------------------------------------------------------------

function nameFeature(q: Person, c: Person): FieldFeature {
  if (!q.name_norm || !c.name_norm) return feat('name', 0, false);
  const edit = nameSimilarity(q.name_norm, c.name_norm);
  const phonetic = phoneticEqual(q.name_dmeta, q.name_dmeta_alt, c.name_dmeta, c.name_dmeta_alt);

  // Sharpen: Jaro-Winkler gives ~0.5–0.6 even for unrelated names, so a raw score
  // is poorly discriminative. Cube the mid-range to suppress coincidental overlap,
  // but treat exact / phonetic matches as the strong signal they are.
  let sim: number;
  let detail: string;
  if (edit >= 0.97) { sim = 1; detail = 'exact name'; }
  else if (phonetic) { sim = Math.max(0.88, edit); detail = 'phonetic match'; }
  else { sim = Math.pow(edit, 3); detail = 'partial name'; }
  return feat('name', sim, true, detail);
}

// --- main -----------------------------------------------------------------

export function extractFeatures(query: Person, candidate: Person): FieldFeature[] {
  const features: FieldFeature[] = [];

  features.push(nameFeature(query, candidate));

  // mobile (last4)
  if (query.mobile_last4 && candidate.mobile_last4) {
    const eq = query.mobile_last4 === candidate.mobile_last4;
    features.push(feat('mobile', eq ? 1 : 0, true, eq ? 'last-4 match' : 'last-4 differ'));
  } else {
    features.push(feat('mobile', 0, false));
  }

  // age band ordinal distance
  if (query.age_band_ord != null && candidate.age_band_ord != null) {
    const d = Math.abs(query.age_band_ord - candidate.age_band_ord);
    features.push(feat('age_band', 1 - d / 6, true, d === 0 ? 'same band' : `${d} band${d === 1 ? '' : 's'} apart`));
  } else {
    features.push(feat('age_band', 0, false));
  }

  // gender (Unknown → neutral / not applicable)
  if (query.gender && candidate.gender && query.gender !== 'Unknown' && candidate.gender !== 'Unknown') {
    const eq = query.gender === candidate.gender;
    features.push(feat('gender', eq ? 1 : 0, true, eq ? 'same' : 'differ'));
  } else {
    features.push(feat('gender', 0, false));
  }

  features.push(lastSeenFeature(query, candidate));

  // language (same-family soft boost)
  if (query.language && candidate.language) {
    const a = query.language.toLowerCase(), b = candidate.language.toLowerCase();
    let sim = 0.2, detail = 'different';
    if (a === b) { sim = 1; detail = 'same language'; }
    else if (languageFamily(a) && languageFamily(a) === languageFamily(b)) { sim = 0.7; detail = 'same family'; }
    features.push(feat('language', sim, true, detail));
  } else {
    features.push(feat('language', 0, false));
  }

  features.push(appearanceFeature(query, candidate));

  // time decay
  const tq = Date.parse(query.reported_at);
  const tc = Date.parse(candidate.reported_at);
  if (Number.isFinite(tq) && Number.isFinite(tc)) {
    const dh = Math.abs(tq - tc) / 3.6e6;
    features.push(feat('time', Math.exp(-dh / TIME_TAU_HOURS), true, `${dh.toFixed(0)}h apart`));
  } else {
    features.push(feat('time', 0, false));
  }

  return features;
}
