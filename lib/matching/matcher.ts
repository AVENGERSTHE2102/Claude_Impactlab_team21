/**
 * Matcher registry — returns the active Matcher implementation based on the
 * MATCHER_IMPL env flag. This is the single seam that lets us "hook in a model
 * soon" without touching the engine, API, or UI.
 *
 *   MATCHER_IMPL=claude  (default) → ClaudeMatcher  (LLM semantic adjudication)
 *   MATCHER_IMPL=embed             → EmbedMatcher   (deterministic stub today)
 */

import type { Matcher } from '../types2';
import { MATCHER_IMPL } from '../config2';
import { ClaudeMatcher } from '../claude2/adjudicate';
import { EmbedMatcher } from './embed';

let cached: Matcher | null = null;

export function getMatcher(): Matcher {
  if (cached) return cached;
  switch (MATCHER_IMPL) {
    case 'embed':
      cached = new EmbedMatcher();
      break;
    case 'claude':
    default:
      cached = new ClaudeMatcher();
      break;
  }
  return cached;
}
