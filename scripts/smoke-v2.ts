/**
 * End-to-end smoke test of the live pipeline (uses the real ANTHROPIC_API_KEY):
 *   npx tsx scripts/smoke-v2.ts
 *
 * Drives a realistic FOUND-person report through: Claude parse/normalize/fill-gaps
 * → Person projection → blocking → per-field features → fusion → Claude adjudication
 * → candidate bands. Prints what an operator would see on /v2/review.
 *
 * Writes a test person into lib/data/runtime.json (delete that file to reset).
 */

import { config } from 'dotenv';
config({ path: '.env.local' });

import { processReport } from '../lib/ingest/pipeline';

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('ANTHROPIC_API_KEY not set (.env.local) — cannot run the live smoke test.');
    process.exit(1);
  }

  const report = {
    text: 'Mujhe Ramkund ke paas ek budhe aadmi mile hain, bhagwa kurta pehna hai, gale me rudraksha mala, marathi bolte hain, lagbhag 70 saal ke. Apna naam theek se nahi bata pa rahe.',
    intent: 'FOUND' as const,
    channel: 'operator' as const,
    consent: false,
  };

  console.log('INBOUND (Hindi, romanized):\n  ', report.text, '\n');
  const t0 = Date.now();
  const { person, candidates } = await processReport(report);

  console.log('PARSED → Person:');
  console.log('  name:', person.name_raw ?? '(none)', '| gender:', person.gender, '| age:', person.age_band, '| lang:', person.language);
  console.log('  last_seen:', person.last_seen_raw, '→ zone', person.zone_id, `(${person.cluster})`);
  console.log('  appearance:', person.appearance_text);
  console.log('  appearance_tags:', JSON.stringify(person.appearance_tags));
  console.log('  blocking_keys:', person.blocking_keys.slice(0, 10).join(', '), '...\n');

  console.log(`CANDIDATES (${candidates.length}) — top 5:`);
  for (const c of candidates.slice(0, 5)) {
    const f = c.fusion;
    const top = f.features.filter((x) => x.applicable && x.sim > 0.4).map((x) => `${x.field}=${(x.sim * 100).toFixed(0)}%`).join(' ');
    console.log(`  • ${(f.score * 100).toFixed(0)}% ±${(f.error_margin * 100).toFixed(0)} [${f.band}]  ${c.candidate.name_raw ?? '(unnamed)'} @${c.candidate.last_seen_raw}  {${top}}`);
    if (c.adjudication) {
      console.log(`      claude: same=${c.adjudication.is_same_person} conf=${(c.adjudication.confidence * 100).toFixed(0)}%  "${c.adjudication.reasoning}"`);
    }
  }
  console.log(`\nDone in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((e) => { console.error('SMOKE FAILED:', e); process.exit(1); });
