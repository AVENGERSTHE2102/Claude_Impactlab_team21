/**
 * Embedding-based matcher — the "hook in a model soon" seam.
 *
 * This is a STUB that implements the same `Matcher` interface as the Claude
 * adjudicator. Today it has no embedding model wired, so:
 *   - computeEmbedding() returns null (Person.appearance_vec stays null, and the
 *     appearance feature simply falls back to canonical tag overlap).
 *   - EmbedMatcher.adjudicate() decides purely from the deterministic fused
 *     score (no network, instant) — useful for batch accuracy evaluation.
 *
 * To productionize: implement computeEmbedding() against a multilingual
 * embedding model, backfill Person.appearance_vec, and either keep EmbedMatcher
 * (cheap) or use a HybridMatcher (embedding pre-rank + Claude on the middle band).
 * No other file changes.
 */

import type { Matcher, MatchInput, AdjudicationResult } from '../types2';

export async function computeEmbedding(_text: string): Promise<number[] | null> {
  // Not wired yet. Returning null keeps the appearance feature on tag-overlap.
  return null;
}

export class EmbedMatcher implements Matcher {
  readonly id = 'embed-stub';

  async adjudicate(input: MatchInput): Promise<AdjudicationResult> {
    const agreeing = input.features.filter((f) => f.applicable && f.sim >= 0.7).map((f) => f.field);
    const conflicting = input.features.filter((f) => f.applicable && f.sim <= 0.2).map((f) => f.field);
    return {
      is_same_person: input.fusedScore >= 0.7,
      confidence: input.fusedScore,
      agreeing_fields: agreeing,
      conflicting_fields: conflicting,
      reasoning: `Deterministic decision from fused score ${(input.fusedScore * 100).toFixed(0)}% (no embedding model wired yet).`,
      matcher_id: this.id,
    };
  }
}
