/**
 * Voice transcript cleaner + structured field extractor.
 * Takes a raw Transcription (from Sarvam/Whisper/stub) and returns CleanedVoice:
 *   - cleaned disfluencies
 *   - English translation
 *   - extracted NormalizedReport fields (same shape as lib/claude/parse.ts)
 *   - operator highlights (top 3-5 actionable facts)
 */

import { client, extractJson } from '../anthropic';
import { MODELS, AGE_BANDS } from '../config';
import type { Transcription, CleanedVoice, NormalizedReport, VoiceHighlight } from '../types';

const STUB_TRANSCRIPT = '[voice transcription unavailable — no STT key configured]';

const SYSTEM = `You are the voice intake processor for JeevSamveda Setu, a missing-persons reunion system at the Nashik–Trimbakeshwar Kumbh Mela 2027.

You receive a raw voice transcript that may contain disfluencies, filler words, false starts, and code-switching between Indian languages (Hindi, Marathi, Bhojpuri, Gujarati, Telugu, Tamil, Bengali, etc.) and English.

Your task:
1. Clean the transcript: remove disfluencies ("um","uh","acha","haan"), false starts, repetitions.
2. Translate to fluent English.
3. Extract structured fields for the missing-persons report.
4. Generate 3-5 operator highlights — the most actionable facts.

Extract these fields (same schema used across the system):
- "intent": "LOST" (looking for someone) | "FOUND" (has found / is with an unidentified person)
- "name": string or null
- "gender": "Male" | "Female" | "Unknown" or null
- "age_band": one of ${AGE_BANDS.join(', ')} — infer from context words ("child","budhe","elderly"). null if unsure.
- "language": speaker's language in English (e.g. "Marathi"), if detectable
- "last_seen": short landmark name in English if possible
- "appearance": cleaned one-line English description
- "appearance_tags": { "garment_color": [..], "garment_type": [..], "accessories": [..], "build": "..", "height": "..", "hair": "..", "complexion": "..", "distinguishing": [..] }
- "mobile": phone number if mentioned, else null
- "category": CHILD | ELDERLY | ADULT | WOMAN_IN_DISTRESS | MEDICAL (best guess)
- "severity": RED | AMBER | GREEN (RED = child / elderly 60+ / woman alone in distress / medical / separated >1hr; AMBER = adult with some distress; GREEN = adult, calm)
- "severity_reason": one short sentence
- "confidences": per-field confidence 0..1 (>0.8 = explicitly stated, <0.5 = inferred)

Highlights: array of the 3-5 most important facts for an operator:
{ "label": "Last seen", "value": "...", "importance": "high" | "med" }
Good labels: "Last seen", "Wearing", "Phone", "Name", "Age", "Distinguishing feature"

Respond with ONLY raw JSON — no markdown, no prose.

JSON shape:
{
  "translated_en": "...",
  "detected_language": "...",
  "fields": {
    "intent": "LOST|FOUND",
    "name": string|null,
    "gender": "Male|Female|Unknown"|null,
    "age_band": string|null,
    "language": string|null,
    "last_seen": string|null,
    "appearance": string|null,
    "appearance_tags": object|null,
    "mobile": string|null,
    "category": "CHILD|ELDERLY|ADULT|WOMAN_IN_DISTRESS|MEDICAL"|null,
    "severity": "RED|AMBER|GREEN"|null,
    "severity_reason": string|null,
    "confidences": { "<field>": number }
  },
  "highlights": [
    { "label": "...", "value": "...", "importance": "high"|"med" }
  ]
}`;

export async function cleanAndExtract(t: Transcription): Promise<CleanedVoice> {
  // Graceful stub handling — don't call Claude on an empty placeholder
  if (t.transcript === STUB_TRANSCRIPT || t.transcript.trim() === '') {
    const highlights: VoiceHighlight[] = [
      {
        label: 'STT Status',
        value: 'Voice transcription unavailable — configure SARVAM_API_KEY or GROQ_API_KEY',
        importance: 'high',
      },
    ];
    const emptyFields: NormalizedReport = {
      intent: 'LOST',
      name: null,
      gender: null,
      age_band: null,
      language: null,
      last_seen: null,
      appearance: null,
      appearance_tags: null,
      mobile: null,
      category: null,
      severity: null,
      severity_reason: null,
      highlights,
      confidences: {},
    };
    return {
      original: t.transcript,
      translated_en: '',
      detected_language: 'Unknown',
      source: t.source,
      fields: emptyFields,
      highlights,
    };
  }

  const message = await client.messages.create({
    model: MODELS.clean,
    max_tokens: 1200,
    system: SYSTEM,
    messages: [{ role: 'user', content: t.transcript }],
  });

  const textBlock = message.content.find((b) => b.type === 'text');
  if (!textBlock || textBlock.type !== 'text') {
    throw new Error('[cleanAndExtract] No text response from Claude');
  }

  type RawOutput = {
    translated_en?: string;
    detected_language?: string;
    fields?: Partial<NormalizedReport>;
    highlights?: VoiceHighlight[];
  };

  const raw = JSON.parse(extractJson(textBlock.text)) as RawOutput;

  const highlights: VoiceHighlight[] = Array.isArray(raw.highlights)
    ? raw.highlights.slice(0, 5).map((h) => ({
        label: String(h.label || ''),
        value: String(h.value || ''),
        importance: (h.importance === 'high' || h.importance === 'med') ? h.importance : 'med',
      }))
    : [];

  const fields: NormalizedReport = {
    intent: (raw.fields?.intent as NormalizedReport['intent']) || 'LOST',
    name: raw.fields?.name ?? null,
    gender: (raw.fields?.gender as NormalizedReport['gender']) ?? null,
    age_band: (raw.fields?.age_band as NormalizedReport['age_band']) ?? null,
    language: raw.fields?.language ?? null,
    last_seen: raw.fields?.last_seen ?? null,
    appearance: raw.fields?.appearance ?? null,
    appearance_tags: raw.fields?.appearance_tags ?? null,
    mobile: raw.fields?.mobile ?? null,
    category: raw.fields?.category ?? null,
    severity: raw.fields?.severity ?? null,
    severity_reason: raw.fields?.severity_reason ?? null,
    highlights,
    confidences: raw.fields?.confidences ?? {},
  };

  return {
    original: t.transcript,
    translated_en: raw.translated_en || '',
    detected_language: raw.detected_language || t.language || 'Unknown',
    source: t.source,
    fields,
    highlights,
  };
}
