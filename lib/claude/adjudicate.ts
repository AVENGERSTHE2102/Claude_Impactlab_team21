/**
 * ClaudeMatcher — the default, pluggable Matcher implementation.
 *
 * Given a candidate pair plus the deterministic per-field features and the fused
 * score (as a prior), Claude makes the "is this the same human?" judgement that
 * pure heuristics can't: reconciling a LOST description ("I lost my father, old
 * man in saffron") with a FOUND one ("elderly man, orange kurta, confused"),
 * tolerating blanks as unknowns, and reasoning over vague multilingual
 * appearance. It returns a structured verdict + short reasoning for the operator.
 *
 * PRIVACY: only DESCRIPTIVE fields are sent to the model — never phone numbers
 * or reporter handles.
 */

import { client, extractJson } from '../anthropic';
import { MODELS } from '../config';
import type { Matcher, MatchInput, AdjudicationResult, Person } from '../types';

function descriptor(p: Person) {
  return {
    role: p.role,
    name: p.name_raw, // descriptive, needed to judge identity; NOT a phone/handle
    gender: p.gender,
    age_band: p.age_band,
    language: p.language,
    last_seen: p.last_seen_raw,
    appearance: p.appearance_text,
    appearance_tags: p.appearance_tags,
    reported_at: p.reported_at,
  };
}

const SYSTEM = `You are the match adjudicator for JeevSamveda Setu, reuniting missing pilgrims at the Kumbh Mela 2027.

You are given TWO person reports (A and B) and a set of pre-computed field similarities plus a heuristic fused score. Decide whether A and B describe the SAME human being.

Critical guidance:
- Fields are often blank or uncertain. A BLANK field is UNKNOWN, never a contradiction. Only treat a field as conflicting when BOTH sides state clearly different values (e.g. gender Male vs Female, or incompatible ages like 0-12 vs 71-80).
- One report may be "LOST" (a family describing who they seek) and the other "FOUND" (someone describing a stranger they found). Match the description across this inversion.
- Appearance is vague and multilingual — saffron/orange/bhagwa are the same; "mala" and "rudraksha" co-occur on sadhus. Weigh shared distinctive cues (a hearing aid, a limp, a specific garment) heavily; weigh generic cues (just "old") lightly.
- Be conservative: a wrong reunion (especially of a child or elder) is worse than a missed one. If genuinely unsure, set is_same_person=false with a moderate confidence and explain.

Respond with ONLY raw JSON:
{
  "is_same_person": boolean,
  "confidence": number,          // 0..1, your certainty in the decision
  "agreeing_fields": [string],   // fields that support same-person
  "conflicting_fields": [string],// fields that clearly contradict
  "reasoning": string            // ONE or TWO sentences, plain, for a volunteer
}`;

export class ClaudeMatcher implements Matcher {
  readonly id = 'claude';

  async adjudicate(input: MatchInput): Promise<AdjudicationResult> {
    const payload = {
      A: descriptor(input.query),
      B: descriptor(input.candidate),
      field_similarities: input.features
        .filter((f) => f.applicable)
        .map((f) => ({ field: f.field, similarity: Number(f.sim.toFixed(2)), note: f.detail })),
      heuristic_fused_score: Number(input.fusedScore.toFixed(2)),
    };

    const message = await client.messages.create({
      model: MODELS.adjudicate,
      max_tokens: 500,
      system: SYSTEM,
      messages: [{ role: 'user', content: JSON.stringify(payload, null, 2) }],
    });

    const textBlock = message.content.find((b) => b.type === 'text');
    if (!textBlock || textBlock.type !== 'text') throw new Error('No text from adjudicator');

    const r = JSON.parse(extractJson(textBlock.text)) as Partial<AdjudicationResult>;
    return {
      is_same_person: !!r.is_same_person,
      confidence: typeof r.confidence === 'number' ? Math.max(0, Math.min(1, r.confidence)) : input.fusedScore,
      agreeing_fields: r.agreeing_fields ?? [],
      conflicting_fields: r.conflicting_fields ?? [],
      reasoning: r.reasoning ?? '',
      matcher_id: this.id,
    };
  }
}
