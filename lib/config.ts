/**
 * Central configuration for the v2 matching engine: models, fusion weights,
 * thresholds, age-band ordering, language families. Everything tunable lives
 * here so field calibration touches one file.
 */

import type { AgeBand } from './types2';

// ---------------------------------------------------------------------------
// Models (configurable via env). Default to the model already wired in the app.
// Latest Claude family: Opus 4.8 (most capable), Sonnet 4.6 (balanced), Haiku 4.5 (cheap/fast).
// ---------------------------------------------------------------------------

export const MODELS = {
  /** Parse noisy multilingual text → structured fields. Sonnet for extraction quality. */
  parse: process.env.MODEL_PARSE || 'claude-sonnet-4-6',
  /** Adjudicate a candidate pair (same person?). The "ML brain" for now. */
  adjudicate: process.env.MODEL_ADJUDICATE || 'claude-sonnet-4-6',
  /** Clean/translate/highlight a voice transcript. */
  clean: process.env.MODEL_CLEAN || 'claude-sonnet-4-6',
} as const;

/** Which Matcher implementation to use. 'claude' now; 'embed'/'hybrid' later. */
export const MATCHER_IMPL = process.env.MATCHER_IMPL || 'claude';

// ---------------------------------------------------------------------------
// Fusion weights — sum to 1.0 when every feature is present. When a field is
// missing its weight is excluded and the rest are renormalized (see fuse.ts).
// ---------------------------------------------------------------------------

// Weights reflect INFORMATION CONTENT (discriminative power), not intuition.
// Agreeing on a specific name or a phone is strong evidence (low chance of random
// agreement); agreeing on a 7-value age band or binary gender is weak. Without
// this, two random elderly male Telugu pilgrims at Ramkund score ~80% on nothing.
export const WEIGHTS: Record<string, number> = {
  name: 0.28,        // specific, high-cardinality → strong
  mobile: 0.26,      // last-4 of phone → strong when present
  appearance: 0.18,  // user priority; specific cues are discriminative
  last_seen: 0.10,   // ~20 landmarks; duplicates often differ here, so modest
  age_band: 0.06,    // only 7 values → weak
  language: 0.05,    // ~10 values → weak
  gender: 0.04,      // binary → very weak
  time: 0.03,
};

export const WEIGHT_TOTAL = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------------------
// Confidence bands. A wrong reunion (especially a child) is worse than a slow
// one, so AUTO_MERGE is deliberately conservative and we prefer human REVIEW.
// ---------------------------------------------------------------------------

export const BANDS = {
  AUTO_MERGE_SCORE: 0.86,
  AUTO_MERGE_MAX_MARGIN: 0.10,
  /** AUTO_MERGE also requires a strong anchor: a mobile match OR appearance ≥ this. */
  AUTO_MERGE_APPEARANCE_ANCHOR: 0.8,
  REVIEW_MIN_SCORE: 0.55,
} as const;

// ---------------------------------------------------------------------------
// Age bands — ordered; ordinal distance feeds the age feature.
// ---------------------------------------------------------------------------

export const AGE_BANDS: AgeBand[] = ['0-12', '13-17', '18-40', '41-60', '61-70', '71-80', '80+'];

export function ageBandOrd(band: string | null | undefined): number | null {
  if (!band) return null;
  const i = AGE_BANDS.indexOf(band.trim() as AgeBand);
  return i === -1 ? null : i;
}

// ---------------------------------------------------------------------------
// Language families — same-family languages get a soft boost, never a gate.
// Mirrors the dataset's 10 ~equal languages spanning the Hindi belt & Dravidian.
// ---------------------------------------------------------------------------

export const LANGUAGE_FAMILY: Record<string, string> = {
  hindi: 'HINDI_BELT',
  bhojpuri: 'HINDI_BELT',
  awadhi: 'HINDI_BELT',
  maithili: 'HINDI_BELT',
  marathi: 'MARATHI',
  konkani: 'MARATHI',
  gujarati: 'GUJARATI',
  rajasthani: 'GUJARATI',
  bengali: 'BENGALI',
  odia: 'BENGALI',
  assamese: 'BENGALI',
  telugu: 'DRAVIDIAN',
  tamil: 'DRAVIDIAN',
  kannada: 'DRAVIDIAN',
  malayalam: 'DRAVIDIAN',
  punjabi: 'PUNJABI',
  urdu: 'HINDI_BELT',
};

export function languageFamily(lang: string | null | undefined): string | null {
  if (!lang) return null;
  return LANGUAGE_FAMILY[lang.trim().toLowerCase()] || null;
}

/** Time-decay constant (hours) for the temporal feature. */
export const TIME_TAU_HOURS = 12;

/** Cap on candidates returned by blocking per query. */
export const MAX_CANDIDATES = 40;

/** Default PII retention window (hours) after a report, for the purge job. */
export const RETAIN_HOURS = 72;
