/**
 * Score fusion + error margin + confidence bands.
 *
 * Weighted average over APPLICABLE features only, renormalized by the weight
 * actually present — so a sparse record (name+mobile blank) isn't unfairly
 * deflated; it just carries a wider error margin. This is the honest "how sure
 * are we" the design calls for.
 */

import type { FieldFeature, FusionResult, Band } from '../types2';
import { WEIGHTS, WEIGHT_TOTAL, BANDS } from '../config2';

export function fuse(features: FieldFeature[], matcherUncertainty = 0): FusionResult {
  const present = features.filter((f) => f.applicable);

  let W = 0;
  let raw = 0;
  for (const f of present) {
    const w = WEIGHTS[f.field] ?? 0;
    W += w;
    raw += w * f.sim;
  }

  const score = W > 0 ? raw / W : 0;
  const coverage = WEIGHT_TOTAL > 0 ? W / WEIGHT_TOTAL : 0;
  // sparse evidence widens the margin; the matcher's own doubt adds to it
  const error_margin = Math.min(1, (1 - coverage) * 0.5 + matcherUncertainty);

  const band = classify(score, error_margin, features);
  return { score, coverage, error_margin, band, features };
}

function classify(score: number, margin: number, features: FieldFeature[]): Band {
  if (score < BANDS.REVIEW_MIN_SCORE) return 'IGNORE';

  const mobile = features.find((f) => f.field === 'mobile');
  const appearance = features.find((f) => f.field === 'appearance');
  const hasAnchor =
    (mobile?.applicable && mobile.sim >= 1) ||
    (appearance?.applicable && appearance.sim >= BANDS.AUTO_MERGE_APPEARANCE_ANCHOR);

  if (score >= BANDS.AUTO_MERGE_SCORE && margin <= BANDS.AUTO_MERGE_MAX_MARGIN && hasAnchor) {
    return 'AUTO_MERGE';
  }
  return 'REVIEW';
}

/** Convenience: percentage strings for the UI. */
export function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}
