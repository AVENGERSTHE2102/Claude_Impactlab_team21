/**
 * JeevSamveda v2 ("Setu") — domain types for the WhatsApp-native
 * cross-center missing-persons matching engine.
 *
 * Design principle that pervades these types: MISSING ≠ MISMATCH.
 * Almost every field is optional/uncertain (name 15% blank, mobile 20% blank,
 * appearance vague & multilingual, location a free-text landmark). Matching is
 * probabilistic record linkage, never an equality check.
 */

// Reuse the v1 classification vocabulary so the dashboard/triage stays consistent.
import type { Severity, PersonCategory } from './types';
export type { Severity, PersonCategory };

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export type AgeBand = '0-12' | '13-17' | '18-40' | '41-60' | '61-70' | '71-80' | '80+';
export type Gender = 'Male' | 'Female' | 'Unknown';

/** Whether a report is someone *looking for* a person, or *reporting a found* person. */
export type Role = 'LOST' | 'FOUND';

/** Inbound channel for a report. */
export type Channel = 'whatsapp' | 'telegram' | 'sms' | 'operator' | 'seed';

/** Confidence band assigned by fusion + adjudication. */
export type Band = 'AUTO_MERGE' | 'REVIEW' | 'IGNORE';

/** Operator / system decision on a candidate pair. */
export type Decision = 'SAME' | 'DIFFERENT' | 'UNSURE' | null;

// ---------------------------------------------------------------------------
// Appearance (the user's priority: match on appearance description)
// ---------------------------------------------------------------------------

/** Canonical, language-agnostic appearance cues extracted by Claude at ingest.
 *  Free multilingual text → this structured shape so a Hindi description and an
 *  English one collapse to the same tags ("भगवा कुर्ता" ≈ "saffron kurta"). */
export interface AppearanceTags {
  garment_color?: string[];   // e.g. ["saffron","white"]
  garment_type?: string[];    // e.g. ["kurta","saree","dhoti"]
  accessories?: string[];     // e.g. ["rudraksha","mala","tilak","spectacles","hearing_aid","walking_stick"]
  build?: string;             // "thin" | "heavy" | "average" | "frail"
  height?: string;            // "short" | "tall" | "average"
  hair?: string;              // "grey" | "bald" | "long" | "braided"
  complexion?: string;        // "fair" | "dark" | "wheatish"
  distinguishing?: string[];  // scars, limp, blind, etc.
}

// ---------------------------------------------------------------------------
// NormalizedReport — output of the ingestion pipeline (voice/text → fields)
// ---------------------------------------------------------------------------

export interface NormalizedReport {
  intent: Role;
  name: string | null;
  gender: Gender | null;
  age_band: AgeBand | null;
  language: string | null;
  last_seen: string | null;       // free-text landmark, resolved later by gazetteer
  appearance: string | null;      // cleaned free-text appearance
  appearance_tags: AppearanceTags | null;
  mobile: string | null;          // reporter / family contact, PII (consent-gated)
  // --- direct classification (produced at parse/clean time) ---
  category: PersonCategory | null;   // CHILD | ELDERLY | ADULT | WOMAN_IN_DISTRESS | MEDICAL
  severity: Severity | null;         // RED | AMBER | GREEN
  severity_reason: string | null;
  // --- operator highlights: the most important facts pulled to the top ---
  highlights: VoiceHighlight[];
  /** Per-field self-reported confidence 0..1 — feeds fusion coverage. */
  confidences: Partial<Record<string, number>>;
}

// ---------------------------------------------------------------------------
// Person — the normalized match index (one row per report)
// ---------------------------------------------------------------------------

export interface Person {
  id: string;
  report_id: string;
  role: Role;
  status: 'OPEN' | 'MATCHED' | 'REUNITED' | 'CLOSED';

  // raw-ish, human-readable
  name_raw: string | null;
  gender: Gender | null;
  age_band: AgeBand | null;
  language: string | null;
  last_seen_raw: string | null;
  appearance_text: string | null;
  appearance_tags: AppearanceTags | null;
  mobile_raw: string | null;
  category: PersonCategory | null;   // direct classification (for dashboard/triage)
  severity: Severity | null;

  // normalized / derived match keys (computed at ingest/seed)
  name_norm: string | null;       // transliterated, lowercased
  name_dmeta: string | null;      // phonetic primary code
  name_dmeta_alt: string | null;  // phonetic alternate code
  mobile_last4: string | null;
  zone_id: number | null;
  cluster: string | null;         // 'NASHIK' | 'TRIMBAK' | 'OUTER'
  lon: number | null;
  lat: number | null;
  age_band_ord: number | null;    // 0..6
  appearance_vec: number[] | null; // embedding (null until a model is wired)
  blocking_keys: string[];

  // provenance
  channel: Channel;
  reported_at: string;            // ISO
  source_case_id?: string | null; // original CSV case_id (for seed/ground-truth)
  is_duplicate_seed?: boolean;    // ground-truth flag from the synthetic dataset
  created_at: string;
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

export interface FieldFeature {
  field: string;
  sim: number;          // 0..1
  applicable: boolean;  // false when either side is missing → dropped from fusion
  detail?: string;      // human-readable note for the UI ("phonetic match", "adjacent zone")
}

export interface FusionResult {
  score: number;         // 0..1, normalized to evidence actually present
  coverage: number;      // 0..1, how much of the ideal evidence we had
  error_margin: number;  // ± band width — widens when evidence is sparse / matcher unsure
  band: Band;
  features: FieldFeature[];
}

export interface AdjudicationResult {
  is_same_person: boolean;
  confidence: number;            // 0..1 — the matcher's own certainty
  agreeing_fields: string[];
  conflicting_fields: string[];
  reasoning: string;             // short, shown to operator + logged
  matcher_id: string;
}

export interface MatchInput {
  query: Person;
  candidate: Person;
  features: FieldFeature[];
  fusedScore: number;
}

/** Pluggable matcher. Claude adjudicates now; an embedding/ML model swaps in
 *  later by implementing this same interface (one new file + an env flag). */
export interface Matcher {
  readonly id: string;
  adjudicate(input: MatchInput): Promise<AdjudicationResult>;
}

export interface Candidate {
  id: string;
  query_id: string;
  candidate_id: string;
  block_reason: string[];
  fusion: FusionResult;
  adjudication: AdjudicationResult | null;
  decided_by: string | null;     // 'claude' | operator name | null
  decision: Decision;
  created_at: string;
}

/** A candidate enriched with the actual Person records, for the UI/API. */
export interface ScoredCandidate extends Candidate {
  query: Person;
  candidate: Person;
}

export interface ConfirmedMatch {
  id: string;
  person_a: string;
  person_b: string;
  confidence: number;
  method: 'auto' | 'operator' | 'claude';
  evidence: { features: FieldFeature[]; adjudication: AdjudicationResult | null };
  confirmed_by: string | null;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Reports / pipeline / audit
// ---------------------------------------------------------------------------

export interface ReportRecord {
  id: string;
  channel: Channel;
  intent: Role;
  from_handle: string | null;    // PII, consent-gated
  raw_text: string | null;
  raw_lang: string | null;
  voice_transcript: string | null;
  voice_source: 'sarvam' | 'whisper' | 'stub' | null;
  audio_base64: string | null;     // the voice note itself (for UI playback)
  audio_mime: string | null;
  has_audio?: boolean;             // set by list endpoints that strip the heavy base64
  image_base64?: string | null;     // inbound WhatsApp/operator photo evidence
  image_mime?: string | null;
  has_image?: boolean;              // set by list endpoints that strip the heavy base64
  normalized: NormalizedReport | null;
  person_id: string | null;
  consent: boolean;
  retain_until: string | null;   // ISO date — retention policy
  created_at: string;
}

export interface AuditEntry {
  id: number;
  actor: string;                 // 'system' | operator | 'claude'
  action: 'INGEST' | 'MATCH_RUN' | 'AUTO_MERGE' | 'DECIDE' | 'BROADCAST' | 'NOTIFY' | 'REDACT';
  entity: string | null;
  entity_id: string | null;
  detail: Record<string, unknown>;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Voice
// ---------------------------------------------------------------------------

export interface Transcription {
  transcript: string;
  language: string;
  source: 'sarvam' | 'whisper' | 'stub';
}

export interface VoiceHighlight {
  label: string;       // "Last seen", "Wearing", "Phone"
  value: string;
  importance: 'high' | 'med';
}

export interface CleanedVoice {
  original: string;
  translated_en: string;
  detected_language: string;
  source?: 'sarvam' | 'whisper' | 'stub';
  fields: NormalizedReport;
  highlights: VoiceHighlight[];
}

// ---------------------------------------------------------------------------
// Gazetteer
// ---------------------------------------------------------------------------

export interface LandmarkResolution {
  name: string;
  lon: number;
  lat: number;
  cluster: string;          // 'NASHIK' | 'TRIMBAK' | 'OUTER'
  zone_id: number;
  adjacent_zones: number[];
  matched: boolean;         // false → fell back to fuzzy / unknown
}
