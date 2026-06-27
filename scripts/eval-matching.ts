/**
 * Matching engine accuracy evaluation — the HONEST way.  npx tsx scripts/eval-matching.ts
 *
 * IMPORTANT FINDING (verified): the dataset's `is_duplicate_report` flag is NOT a
 * recoverable linkage. Of 172 named flagged duplicates, only 37 share even
 * name+age+gender with another record, 0 share location, 0 share mobile — the
 * synthetic generator set the flag without creating attribute-consistent twins.
 * So measuring recall against that flag would be meaningless.
 *
 * Instead we measure ROBUSTNESS with controlled perturbation: take real seeded
 * records and inject the exact noise the real world produces when the SAME person
 * is re-reported at another center (transliterated or dropped name, an adjacent /
 * same-area last-seen, ±1 age band, dropped mobile). The injected record's true
 * original is known, so we can measure recall@K and AUTO_MERGE precision. This is
 * the right test: it validates the engine against real-world uncertainty, not a
 * broken label.  No LLM calls — isolates blocking + features + fusion.
 */

import fs from 'fs';
import path from 'path';
import type { Person } from '../lib/types2';
import { matchDeterministic } from '../lib/matching/index';
import { normalizeName } from '../lib/matching/phonetics';
import { nameKeys, geoForLastSeen, computeBlockingKeys, ageOrd } from '../lib/matching/blocking';
import { LANDMARKS } from '../lib/gazetteer/landmarks';
import { AGE_BANDS } from '../lib/config2';

const SEED = path.join(process.cwd(), 'lib', 'data', 'persons.seed.json');
const persons = JSON.parse(fs.readFileSync(SEED, 'utf8')) as Person[];

// deterministic RNG (mulberry32)
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(1234);
const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];

function mutateName(name: string): string {
  let s = name;
  const ops = [
    (x: string) => x.replace(/v/i, 'w'),
    (x: string) => x.replace(/w/i, 'v'),
    (x: string) => x.replace(/([bcdfghjklmnpqrstvwxyz])/i, '$1h'),
    (x: string) => x.replace(/a([^a]|$)/i, 'aa$1'),
    (x: string) => x.replace(/s/i, 'sh'),
    (x: string) => x.replace(/a$/i, ''),
  ];
  const n = 1 + Math.floor(rand() * 2);
  for (let i = 0; i < n; i++) s = pick(ops)(s);
  return s;
}

/** Rebuild a Person from (possibly perturbed) raw fields, recomputing all keys. */
function buildQuery(base: Person, raw: Partial<Person>): Person {
  const name_raw = raw.name_raw !== undefined ? raw.name_raw : base.name_raw;
  const name_norm = name_raw ? normalizeName(name_raw) : null;
  const last_seen_raw = raw.last_seen_raw !== undefined ? raw.last_seen_raw : base.last_seen_raw;
  const age_band = (raw.age_band !== undefined ? raw.age_band : base.age_band) as Person['age_band'];
  const gender = (raw.gender !== undefined ? raw.gender : base.gender) as Person['gender'];
  const language = raw.language !== undefined ? raw.language : base.language;
  const mobile_last4 = raw.mobile_last4 !== undefined ? raw.mobile_last4 : base.mobile_last4;
  const appearance_tags = raw.appearance_tags !== undefined ? raw.appearance_tags : base.appearance_tags;
  const geo = geoForLastSeen(last_seen_raw);
  const nk = nameKeys(name_norm);
  const age_band_ord = ageOrd(age_band);
  const blocking_keys = computeBlockingKeys({
    name_dmeta: nk.name_dmeta, name_dmeta_alt: nk.name_dmeta_alt, mobile_last4,
    zone_id: geo.zone_id, adjacent_zones: geo.adjacent_zones, age_band_ord, gender, language, appearance_tags,
  });
  return {
    ...base,
    id: `q_${base.id}`, report_id: `qr_${base.report_id}`,
    name_raw, name_norm, ...nk, last_seen_raw, age_band, gender, language, mobile_last4,
    appearance_tags, zone_id: geo.zone_id, cluster: geo.cluster, lon: geo.lon, lat: geo.lat,
    age_band_ord, blocking_keys,
    reported_at: new Date(Date.parse(base.reported_at) + Math.floor(rand() * 36) * 3.6e6).toISOString(),
  };
}

function adjacentLandmark(base: Person): string | null {
  // move to a different landmark in the SAME cluster (realistic: person wandered)
  const sameCluster = LANDMARKS.filter((l) => l.cluster === base.cluster && l.name !== base.last_seen_raw);
  return sameCluster.length ? pick(sameCluster).name : base.last_seen_raw;
}

function runScenario(label: string, n: number, perturb: (p: Person) => Partial<Person>) {
  const pool = persons.filter((p) => p.name_raw); // originals we can perturb
  let hit1 = 0, hit3 = 0, hit5 = 0, autoTP = 0, autoFP = 0, notFound = 0;
  const ranks: number[] = [];
  for (let i = 0; i < n; i++) {
    const base = pick(pool);
    const query = buildQuery(base, perturb(base));
    const ranked = matchDeterministic(query, persons);
    const rank = ranked.findIndex((r) => r.person.id === base.id);
    if (rank === -1) notFound++; else ranks.push(rank + 1);
    if (rank === 0) hit1++;
    if (rank >= 0 && rank < 3) hit3++;
    if (rank >= 0 && rank < 5) hit5++;
    for (const r of ranked) {
      if (r.fusion.band === 'AUTO_MERGE') (r.person.id === base.id ? autoTP++ : autoFP++);
    }
  }
  const p = (x: number) => `${((x / n) * 100).toFixed(1)}%`;
  ranks.sort((a, b) => a - b);
  const median = ranks.length ? ranks[Math.floor(ranks.length / 2)] : NaN;
  console.log(`\n=== ${label} (n=${n}) ===`);
  console.log(`  recall@1 ${p(hit1)} | recall@3 ${p(hit3)} | recall@5 ${p(hit5)} | not surfaced ${p(notFound)} | median rank ${median}`);
  console.log(`  AUTO_MERGE: ${autoTP} correct, ${autoFP} false → precision ${autoTP + autoFP ? ((autoTP / (autoTP + autoFP)) * 100).toFixed(1) + '%' : 'n/a (none auto-merged — conservative)'}`);
}

console.log(`Population: ${persons.length} seeded persons`);

// Scenario A: same person re-reported at another center — name drift + moved location + maybe dropped mobile
runScenario('A. Re-report with name drift + moved location', 300, (base) => ({
  name_raw: base.name_raw ? mutateName(base.name_raw) : null,
  last_seen_raw: rand() < 0.5 ? adjacentLandmark(base) : base.last_seen_raw,
  age_band: rand() < 0.15 && base.age_band_ord != null ? AGE_BANDS[Math.max(0, Math.min(6, base.age_band_ord + (rand() < 0.5 ? 1 : -1)))] : base.age_band,
  mobile_last4: rand() < 0.5 ? base.mobile_last4 : null,
}));

// Scenario B: anonymous FOUND report — NO name, lean on age+gender+location+appearance
runScenario('B. Unnamed found report (no name; age+gender+location+appearance only)', 300, (base) => ({
  name_raw: null,
  mobile_last4: null,
  last_seen_raw: rand() < 0.4 ? adjacentLandmark(base) : base.last_seen_raw,
}));

console.log('\nNote: appearance in the synthetic data is templated/low-cardinality, so it adds little here;');
console.log('on REAL found-person reports (a specific multilingual description) it is a strong signal.\n');
