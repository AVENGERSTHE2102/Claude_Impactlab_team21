/**
 * Seed the v2 match index from the synthetic dataset.
 *
 *   npx tsx scripts/seed-persons.ts
 *
 * Reads backend/Synthetic_Missing_Persons_2500.csv and writes
 * lib/data/persons.seed.json — each row projected into a normalized Person with
 * all match keys (phonetic name codes, mobile last-4, gazetteer zone, age ordinal,
 * rule-based appearance tags, blocking keys). Appearance tags here are extracted
 * by a fast keyword rule (not the LLM) so seeding 2,500 rows is instant and free;
 * the live pipeline uses Claude for richer tagging.
 */

import fs from 'fs';
import path from 'path';
import { normalizeName } from '../lib/matching/phonetics';
import { computeBlockingKeys, nameKeys, geoForLastSeen, ageOrd } from '../lib/matching/blocking';
import type { Person, AppearanceTags } from '../lib/types2';

const CSV = path.join(process.cwd(), '..', 'backend', 'Synthetic_Missing_Persons_2500.csv');
const OUT_DIR = path.join(process.cwd(), 'lib', 'data');
const OUT = path.join(OUT_DIR, 'persons.seed.json');

// --- minimal RFC-4180-ish CSV parser (handles quoted fields w/ commas) ------
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(field); field = ''; }
      else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (ch === '\r') { /* skip */ }
      else field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}

// --- rule-based appearance tagger -------------------------------------------
const COLORS = ['saffron', 'orange', 'white', 'red', 'blue', 'green', 'yellow', 'black', 'pink', 'brown', 'grey', 'gray', 'cream', 'maroon', 'purple'];
const GARMENTS = ['kurta', 'saree', 'sari', 'dhoti', 'shirt', 'pant', 'sherwani', 'salwar', 'lungi', 'shawl', 'topi', 'cap', 'turban', 'pagdi', 'blouse', 'frock', 'sweater', 'jacket', 'scarf'];
const ACCESSORIES: Record<string, string> = {
  rudraksha: 'rudraksha', mala: 'mala', tilak: 'tilak', spectacles: 'spectacles', glasses: 'spectacles', chashma: 'spectacles',
  stick: 'walking_stick', lathi: 'walking_stick', cane: 'walking_stick', 'hearing aid': 'hearing_aid', bangles: 'bangles',
  bindi: 'bindi', watch: 'watch', bag: 'bag', umbrella: 'umbrella', earring: 'earrings', nose: 'nose_ring',
};
const BUILD = ['thin', 'slim', 'heavy', 'fat', 'frail', 'stout', 'lean'];
const HAIR = ['bald', 'grey hair', 'white hair', 'long hair', 'braided', 'beard', 'moustache'];
const DISTINCT = ['scar', 'limp', 'blind', 'deaf', 'mute', 'wheelchair', 'amputee', 'birthmark', 'mole', 'tattoo'];

function tagAppearance(text: string): AppearanceTags | null {
  if (!text) return null;
  const t = text.toLowerCase();
  const tags: AppearanceTags = {};
  const colors = COLORS.filter((c) => t.includes(c)).map((c) => (c === 'orange' ? 'saffron' : c === 'gray' ? 'grey' : c));
  const garments = GARMENTS.filter((g) => t.includes(g)).map((g) => (g === 'sari' ? 'saree' : g === 'cap' ? 'topi' : g === 'pagdi' ? 'turban' : g));
  const acc = Object.keys(ACCESSORIES).filter((k) => t.includes(k)).map((k) => ACCESSORIES[k]);
  const build = BUILD.find((b) => t.includes(b));
  const hair = HAIR.find((h) => t.includes(h));
  const dist = DISTINCT.filter((d) => t.includes(d));
  if (colors.length) tags.garment_color = [...new Set(colors)];
  if (garments.length) tags.garment_type = [...new Set(garments)];
  if (acc.length) tags.accessories = [...new Set(acc)];
  if (build) tags.build = build === 'slim' || build === 'lean' ? 'thin' : build === 'fat' || build === 'stout' ? 'heavy' : build;
  if (hair) tags.hair = hair;
  if (dist.length) tags.distinguishing = dist;
  return Object.keys(tags).length ? tags : null;
}

function toISO(reportedAt: string): string {
  // "2027-07-28 06:01" → "2027-07-28T06:01:00"
  const s = reportedAt.trim().replace(' ', 'T');
  return s.length === 16 ? `${s}:00` : s;
}

function last4(mobile: string): string | null {
  const digits = (mobile || '').replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : null;
}

// --- main -------------------------------------------------------------------
function main() {
  const raw = fs.readFileSync(CSV, 'utf8');
  const rows = parseCSV(raw);
  const header = rows[0];
  const idx = (name: string) => header.indexOf(name);

  const cName = idx('missing_person_name');
  const cGender = idx('gender');
  const cAge = idx('age_band');
  const cLang = idx('language');
  const cLastSeen = idx('last_seen_location');
  const cMobile = idx('reporter_mobile');
  const cDesc = idx('physical_description');
  const cReported = idx('reported_at');
  const cCaseId = idx('case_id');
  const cDup = idx('is_duplicate_report');

  const persons: Person[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.length < header.length) continue;
    const caseId = r[cCaseId];
    if (!caseId) continue;

    const nameRaw = (r[cName] || '').trim() || null;
    const nameNorm = nameRaw ? normalizeName(nameRaw) : null;
    const lastSeen = (r[cLastSeen] || '').trim() || null;
    const appearanceText = (r[cDesc] || '').trim() || null;
    const ageBand = (r[cAge] || '').trim() || null;
    const gender = ((r[cGender] || '').trim() || null) as Person['gender'];
    const language = (r[cLang] || '').trim() || null;
    const mobileRaw = (r[cMobile] || '').trim() || null;

    const geo = geoForLastSeen(lastSeen);
    const nk = nameKeys(nameNorm);
    const tags = appearanceText ? tagAppearance(appearanceText) : null;
    const ageBandOrdinal = ageOrd(ageBand);

    const blocking = computeBlockingKeys({
      name_dmeta: nk.name_dmeta,
      name_dmeta_alt: nk.name_dmeta_alt,
      mobile_last4: last4(mobileRaw || ''),
      zone_id: geo.zone_id,
      adjacent_zones: geo.adjacent_zones,
      age_band_ord: ageBandOrdinal,
      gender,
      language,
      appearance_tags: tags,
    });

    persons.push({
      id: `p_${caseId}`,
      report_id: `r_${caseId}`,
      role: 'LOST',
      status: 'OPEN',
      name_raw: nameRaw,
      gender,
      age_band: ageBand as Person['age_band'],
      language,
      last_seen_raw: lastSeen,
      appearance_text: appearanceText,
      appearance_tags: tags,
      mobile_raw: mobileRaw,
      category: null,
      severity: null,
      name_norm: nameNorm,
      name_dmeta: nk.name_dmeta,
      name_dmeta_alt: nk.name_dmeta_alt,
      mobile_last4: last4(mobileRaw || ''),
      zone_id: geo.zone_id,
      cluster: geo.cluster,
      lon: geo.lon,
      lat: geo.lat,
      age_band_ord: ageBandOrdinal,
      appearance_vec: null,
      blocking_keys: blocking,
      channel: 'seed',
      reported_at: toISO(r[cReported] || ''),
      source_case_id: caseId,
      is_duplicate_seed: (r[cDup] || '').trim().toLowerCase() === 'true',
      created_at: new Date().toISOString(),
    });
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(persons));
  const dups = persons.filter((p) => p.is_duplicate_seed).length;
  const named = persons.filter((p) => p.name_raw).length;
  const withMobile = persons.filter((p) => p.mobile_last4).length;
  const resolved = persons.filter((p) => p.zone_id != null && p.zone_id >= 0).length;
  console.log(`Seeded ${persons.length} persons → ${path.relative(process.cwd(), OUT)}`);
  console.log(`  named: ${named} (${((named / persons.length) * 100).toFixed(1)}%)  with-mobile: ${withMobile}  zone-resolved: ${resolved}`);
  console.log(`  ground-truth duplicates flagged: ${dups} (${((dups / persons.length) * 100).toFixed(1)}%)`);
}

main();
