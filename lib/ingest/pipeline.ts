/**
 * Ingestion pipeline for v2 ("Setu").
 *
 * personFromNormalized  — pure transformation: NormalizedReport + meta → Person
 * processReport         — full pipeline: raw input → parse/transcribe → Person → match
 */

import type {
  Person, ReportRecord, NormalizedReport, ScoredCandidate, Channel, Role,
} from '../types2';
import * as store from '../store2';
import { parseAndNormalize, parseImageAndNormalize } from '../claude2/parse';
import { normalizeName } from '../matching/phonetics';
import { nameKeys, geoForLastSeen, ageOrd, computeBlockingKeys } from '../matching/blocking';
import { runMatch } from '../matching/index';
import { transcribeAndClean } from '../voice/index';

// ---------------------------------------------------------------------------
// personFromNormalized — pure, synchronous
// ---------------------------------------------------------------------------

export function personFromNormalized(
  reportId: string,
  n: NormalizedReport,
  meta: { channel: Channel; reported_at?: string },
): Person {
  const now = new Date().toISOString();

  const name_norm = n.name ? normalizeName(n.name) : null;
  const nk = nameKeys(name_norm);
  const geo = geoForLastSeen(n.last_seen);
  const age_band_ord = ageOrd(n.age_band);

  // Last 4 digits of mobile — strip non-digits first
  const digits = (n.mobile ?? '').replace(/\D/g, '');
  const mobile_last4 = digits.length >= 4 ? digits.slice(-4) : null;

  const blocking_keys = computeBlockingKeys({
    name_dmeta: nk.name_dmeta,
    name_dmeta_alt: nk.name_dmeta_alt,
    mobile_last4,
    zone_id: geo.zone_id,
    adjacent_zones: geo.adjacent_zones,
    age_band_ord,
    gender: n.gender,
    language: n.language,
    appearance_tags: n.appearance_tags,
  });

  const person: Person = {
    id: store.uid(),
    report_id: reportId,
    role: n.intent,
    status: 'OPEN',

    // raw / human-readable
    name_raw: n.name,
    gender: n.gender,
    age_band: n.age_band,
    language: n.language,
    last_seen_raw: n.last_seen,
    appearance_text: n.appearance,
    appearance_tags: n.appearance_tags,
    mobile_raw: n.mobile,
    category: n.category,
    severity: n.severity,

    // derived / blocking
    name_norm,
    name_dmeta: nk.name_dmeta,
    name_dmeta_alt: nk.name_dmeta_alt,
    mobile_last4,
    zone_id: geo.zone_id,
    cluster: geo.cluster,
    lon: geo.lon,
    lat: geo.lat,
    age_band_ord,
    appearance_vec: null,
    blocking_keys,

    // provenance
    channel: meta.channel,
    reported_at: meta.reported_at ?? now,
    created_at: now,
  };

  return person;
}

// ---------------------------------------------------------------------------
// processReport — full async pipeline
// ---------------------------------------------------------------------------

export interface ProcessReportInput {
  text?: string;
  audioBase64?: string;
  mimeType?: string;
  imageBase64?: string;
  imageMimeType?: string;
  intent?: Role;
  channel: Channel;
  from_handle?: string;
  consent?: boolean;
}

export interface ProcessReportResult {
  report: ReportRecord;
  person: Person;
  candidates: ScoredCandidate[];
}

export async function processReport(input: ProcessReportInput): Promise<ProcessReportResult> {
  const {
    text,
    audioBase64,
    mimeType,
    imageBase64,
    imageMimeType,
    intent,
    channel,
    from_handle,
    consent = false,
  } = input;

  const now = new Date().toISOString();
  const retainUntil = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();

  // 1. Parse / transcribe
  let normalized: NormalizedReport;
  let voice_transcript: string | null = null;
  let voice_source: ReportRecord['voice_source'] = null;

  if (audioBase64) {
    const buf = Buffer.from(audioBase64, 'base64');
    const cleaned = await transcribeAndClean(buf, mimeType ?? 'audio/ogg');
    normalized = text?.trim()
      ? await parseAndNormalize(
          `Voice transcript:\n${cleaned.translated_en || cleaned.original}\n\nReporter caption/context:\n${text.trim()}`,
          cleaned.fields.intent ?? intent,
        )
      : cleaned.fields;
    voice_transcript = cleaned.original;
    voice_source = cleaned.source ?? null;
  } else if (imageBase64) {
    normalized = await parseImageAndNormalize(
      imageBase64,
      imageMimeType ?? mimeType ?? 'image/jpeg',
      text,
      intent,
    );
  } else {
    normalized = await parseAndNormalize(text ?? '', intent);
  }

  // 2. Build ReportRecord
  const reportId = store.uid();
  const report: ReportRecord = {
    id: reportId,
    channel,
    intent: normalized.intent,
    from_handle: consent ? (from_handle ?? null) : null,
    raw_text: text ?? null,
    raw_lang: normalized.language,
    voice_transcript,
    voice_source,
    audio_base64: audioBase64 ?? null,
    audio_mime: audioBase64 ? (mimeType ?? 'audio/ogg') : null,
    image_base64: imageBase64 ?? null,
    image_mime: imageBase64 ? (imageMimeType ?? mimeType ?? 'image/jpeg') : null,
    normalized,
    person_id: null,   // filled below
    consent,
    retain_until: retainUntil,
    created_at: now,
  };
  store.addReport(report);

  // 3. Build + persist Person
  const person = personFromNormalized(reportId, normalized, { channel });
  store.addPerson(person);

  // back-fill person_id on the report (in-memory mutation + persist via store)
  report.person_id = person.id;
  store.updateReport(reportId, { person_id: person.id });

  // 4. Audit
  store.audit({
    actor: 'system',
    action: 'INGEST',
    entity: 'person',
    entity_id: person.id,
    detail: {
      channel,
      intent: normalized.intent,
      media: audioBase64 ? 'voice' : imageBase64 ? 'image' : 'text',
      highlights: normalized.highlights ?? [],
    },
  });

  // 5. Run matching
  const candidates = await runMatch(person.id);

  return { report, person, candidates };
}
