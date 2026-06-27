/**
 * Claude-powered ingestion parse: turn a noisy, multilingual, free-text report
 * (typed, or a transcribed voice note) into a structured NormalizedReport with
 * canonical appearance tags and per-field confidences.
 *
 * Handles: code-mixed Hindi/Marathi/regional + broken English; a volunteer
 * paraphrasing a scared elder; "found" vs "looking for" framing. It FILLS small
 * gaps with cautious inference (e.g. infers age_band from "old man") and reports
 * a low confidence for inferred fields so fusion treats them as soft evidence.
 */

import { client, extractJson } from '../anthropic';
import { MODELS, AGE_BANDS } from '../config';
import type { NormalizedReport, Role } from '../types';

type AnthropicImageMime = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';

function normalizeImageMime(mimeType: string): AnthropicImageMime {
  if (
    mimeType === 'image/jpeg' ||
    mimeType === 'image/png' ||
    mimeType === 'image/gif' ||
    mimeType === 'image/webp'
  ) {
    return mimeType;
  }
  return 'image/jpeg';
}

const SYSTEM = `You are the intake parser for JeevSamveda Setu, a missing-persons reunion system at the Nashik–Trimbakeshwar Kumbh Mela 2027.

You receive a raw report about a missing or found person. It may be in ANY Indian language (Hindi, Marathi, Bhojpuri, Awadhi, Maithili, Gujarati, Bengali, Telugu, Tamil, Kannada, etc.), broken English, or a mix. It may be a volunteer paraphrasing a frightened, elderly, non-literate pilgrim, or a transcribed voice note.

Extract a STRICT JSON object. Rules:
- "intent": "FOUND" if the reporter has found / is with an unidentified person; "LOST" if they are looking for someone. Infer from framing.
- Names: extract if stated, else null. Do NOT invent names.
- "age_band": one of ${AGE_BANDS.join(', ')} — infer cautiously from words like "child","old man","elderly","budhe","baccha". If unsure, null.
- "gender": "Male" | "Female" | "Unknown".
- "language": the person's spoken language in English (e.g. "Marathi"), if detectable.
- "last_seen": the place last seen / found, as a short landmark name in English if possible (e.g. "Ramkund Ghat", "Kushavart Kund", "Adgaon Parking"). Keep the original if unsure.
- "appearance": a cleaned one-line English description of how the person looks/dresses.
- "appearance_tags": canonical, language-agnostic cues. Translate to English vocabulary. Shape:
  { "garment_color": [..], "garment_type": [..], "accessories": [..], "build": "..", "height": "..", "hair": "..", "complexion": "..", "distinguishing": [..] }
  Use lowercase singular nouns: colors like "saffron","white"; types like "kurta","saree","dhoti","shirt"; accessories like "rudraksha","mala","tilak","spectacles","walking_stick","hearing_aid". Omit unknown keys.
- "mobile": any phone number mentioned, else null.
- "confidences": object mapping each field you filled to a number 0..1 — HIGH (>0.8) for explicitly stated, LOW (<0.5) for inferred/guessed.
- "category": classify the person as one of CHILD | ELDERLY | ADULT | WOMAN_IN_DISTRESS | MEDICAL (best guess from age/gender/context; ELDERLY if age 61+, CHILD if under 18, MEDICAL if illness/injury mentioned, WOMAN_IN_DISTRESS if a woman appears alone/scared).
- "severity": triage as RED | AMBER | GREEN. RED = child, elderly (60+), a woman alone in distress, any medical symptom, or separated over an hour. AMBER = adult, some distress. GREEN = adult, calm, just needs directions.
- "severity_reason": one short sentence justifying the severity.
- "highlights": an array of the 3-5 MOST IMPORTANT facts for an operator to act on, each { "label": "...", "value": "...", "importance": "high" | "med" }. Good labels: "Last seen", "Wearing", "Phone", "Name", "Age", "Language", "Distinguishing feature". Put the most actionable first.

Respond with ONLY the raw JSON object. No markdown, no prose.

JSON shape:
{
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
  "highlights": [ { "label": "...", "value": "...", "importance": "high"|"med" } ],
  "confidences": { "<field>": number }
}`;

export async function parseAndNormalize(
  rawText: string,
  intentHint?: Role
): Promise<NormalizedReport> {
  const userMsg = intentHint
    ? `[reporter context: this is a ${intentHint} report]\n${rawText}`
    : rawText;

  const message = await client.messages.create({
    model: MODELS.parse,
    max_tokens: 800,
    system: SYSTEM,
    messages: [{ role: 'user', content: userMsg }],
  });

  const textBlock = message.content.find((b) => b.type === 'text');
  if (!textBlock || textBlock.type !== 'text') throw new Error('No text from parser');

  const parsed = JSON.parse(extractJson(textBlock.text)) as Partial<NormalizedReport>;

  // normalize / guard
  const report: NormalizedReport = {
    intent: (parsed.intent as Role) || intentHint || 'LOST',
    name: parsed.name ?? null,
    gender: (parsed.gender as NormalizedReport['gender']) ?? null,
    age_band: (parsed.age_band as NormalizedReport['age_band']) ?? null,
    language: parsed.language ?? null,
    last_seen: parsed.last_seen ?? null,
    appearance: parsed.appearance ?? null,
    appearance_tags: parsed.appearance_tags ?? null,
    mobile: parsed.mobile ?? null,
    category: parsed.category ?? null,
    severity: parsed.severity ?? null,
    severity_reason: parsed.severity_reason ?? null,
    highlights: Array.isArray(parsed.highlights)
      ? parsed.highlights.slice(0, 5).map((h) => ({
          label: String(h.label ?? ''),
          value: String(h.value ?? ''),
          importance: h.importance === 'high' ? 'high' : 'med',
        }))
      : [],
    confidences: parsed.confidences ?? {},
  };
  return report;
}

export async function parseImageAndNormalize(
  imageBase64: string,
  mimeType: string,
  caption?: string,
  intentHint?: Role,
): Promise<NormalizedReport> {
  const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
  const mediaType = normalizeImageMime(mimeType);
  const userText = [
    intentHint ? `Reporter context: this is a ${intentHint} report.` : null,
    caption?.trim() ? `Caption / message text: ${caption.trim()}` : null,
    'Extract the missing/found person fields from the image and caption. If the photo only shows appearance, fill appearance/appearance_tags/highlights and leave unknown identity fields null.',
  ].filter(Boolean).join('\n');

  const message = await client.messages.create({
    model: MODELS.parse,
    max_tokens: 1000,
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: mediaType,
              data: cleanBase64,
            },
          },
          {
            type: 'text',
            text: userText,
          },
        ],
      },
    ],
  });

  const textBlock = message.content.find((b) => b.type === 'text');
  if (!textBlock || textBlock.type !== 'text') throw new Error('No text from image parser');

  const parsed = JSON.parse(extractJson(textBlock.text)) as Partial<NormalizedReport>;

  return {
    intent: (parsed.intent as Role) || intentHint || 'FOUND',
    name: parsed.name ?? null,
    gender: (parsed.gender as NormalizedReport['gender']) ?? null,
    age_band: (parsed.age_band as NormalizedReport['age_band']) ?? null,
    language: parsed.language ?? null,
    last_seen: parsed.last_seen ?? null,
    appearance: parsed.appearance ?? null,
    appearance_tags: parsed.appearance_tags ?? null,
    mobile: parsed.mobile ?? null,
    category: parsed.category ?? null,
    severity: parsed.severity ?? null,
    severity_reason: parsed.severity_reason ?? null,
    highlights: Array.isArray(parsed.highlights)
      ? parsed.highlights.slice(0, 5).map((h) => ({
          label: String(h.label ?? ''),
          value: String(h.value ?? ''),
          importance: h.importance === 'high' ? 'high' : 'med',
        }))
      : [
          {
            label: 'Image',
            value: 'Photo evidence received; appearance extracted for matching',
            importance: 'high',
          },
        ],
    confidences: parsed.confidences ?? {},
  };
}
