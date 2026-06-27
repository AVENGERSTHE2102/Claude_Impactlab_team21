'use client';

import { useState } from 'react';
import { broadcast } from '@/lib/v2/api';
import type { CreateReportResponse } from '@/lib/v2/api';
import { OperatorIntake } from '@/components/v2/OperatorIntake';
import { ReviewCard } from '@/components/v2/ReviewCard';
import { HighlightedTranscript } from '@/components/v2/HighlightedTranscript';
import { Image as ImageIcon, Radio, User, MapPin, Clock, Volume2 } from 'lucide-react';

export default function OperatorPage() {
  const [result, setResult] = useState<CreateReportResponse | null>(null);
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastDone, setBroadcastDone] = useState<{
    zones: number;
    recipients: number;
  } | null>(null);

  function handleResult(data: CreateReportResponse) {
    setResult(data);
    setBroadcastDone(null);
  }

  async function handleBroadcast() {
    if (!result?.person) return;
    setBroadcasting(true);
    try {
      const res = await broadcast({
        person_id: result.person.id,
        message: `Missing person alert: ${result.person.name_raw ?? 'Unknown'} — ${result.person.appearance_text ?? ''}. Last seen: ${result.person.last_seen_raw ?? 'unknown'}. Please check your centre.`,
      });
      setBroadcastDone({ zones: res.zones.length, recipients: res.recipients });
    } finally {
      setBroadcasting(false);
    }
  }

  const report = result?.report;
  const person = result?.person;
  const candidates = result?.candidates ?? [];

  const normalized = report?.normalized;
  const highlights: Array<{ label: string; value: string; importance: 'high' | 'med' }> =
    normalized?.highlights?.length
      ? normalized.highlights
      : normalized
      ? [
          normalized.name ? { label: 'Name', value: normalized.name, importance: 'high' as const } : null,
          normalized.last_seen ? { label: 'Last seen', value: normalized.last_seen, importance: 'high' as const } : null,
          normalized.appearance ? { label: 'Appearance', value: normalized.appearance, importance: 'high' as const } : null,
          normalized.age_band ? { label: 'Age', value: normalized.age_band, importance: 'med' as const } : null,
          normalized.language ? { label: 'Language', value: normalized.language, importance: 'med' as const } : null,
        ].filter((h): h is { label: string; value: string; importance: 'high' | 'med' } => h !== null)
      : [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="font-display text-3xl text-ink tracking-tight mb-1">Operator Console</h1>
        <p className="text-sm text-muted max-w-xl">
          Used at the pilgrimage centre for phoneless pilgrims. Describe what you see or what the
          pilgrim tells you — Claude will parse it and match against the registry.
        </p>
      </div>

      {/* Intake form */}
      <div className="bg-surface-card border border-hairline rounded-xl p-6">
        <OperatorIntake onResult={handleResult} />
      </div>

      {/* Results */}
      {result && person && (
        <div className="space-y-6">
          {/* Person card */}
          <div className="bg-canvas border border-hairline rounded-xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <User size={16} className="text-primary" />
              <h2 className="font-sans font-semibold text-ink text-sm uppercase tracking-wider">
                Registered person
              </h2>
              <span
                className={`ml-auto text-xs font-semibold border px-2.5 py-0.5 rounded-full ${
                  person.role === 'LOST'
                    ? 'bg-error/10 text-error border-error/30'
                    : 'bg-success/10 text-success border-success/30'
                }`}
              >
                {person.role}
              </span>
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              {(
                [
                  ['Name', person.name_raw ?? '—'],
                  ['Gender', person.gender ?? '—'],
                  ['Age band', person.age_band ?? '—'],
                  ['Language', person.language ?? '—'],
                  ['Status', person.status],
                  ['Cluster', person.cluster ?? '—'],
                ] as [string, string][]
              ).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted-soft">{k}</dt>
                  <dd className="font-medium text-body-strong">{v}</dd>
                </div>
              ))}
            </dl>

            {person.appearance_text && (
              <div className="mt-3">
                <dt className="text-xs text-muted-soft mb-0.5">Appearance</dt>
                <dd className="text-sm text-body leading-relaxed">{person.appearance_text}</dd>
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-soft">
              {person.last_seen_raw && (
                <span className="flex items-center gap-1">
                  <MapPin size={11} /> {person.last_seen_raw}
                </span>
              )}
              <span className="flex items-center gap-1">
                <Clock size={11} /> {new Date(person.reported_at).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Transcript / highlights */}
          {(report?.voice_transcript || report?.raw_text || highlights.length > 0) && (
            <div className="bg-surface-soft border border-hairline rounded-xl p-5">
              <h2 className="font-sans font-semibold text-sm text-ink uppercase tracking-wider mb-3">
                Parsed intake
              </h2>
              <HighlightedTranscript
                original={report?.voice_transcript ?? report?.raw_text ?? undefined}
                translated_en={report?.raw_text ?? undefined}
                highlights={highlights}
              />
            </div>
          )}

          {(report?.audio_base64 || report?.image_base64) && (
            <div className="grid gap-4 md:grid-cols-2">
              {report.audio_base64 && (
                <div className="bg-canvas border border-hairline rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <Volume2 size={16} className="text-primary" />
                    <h2 className="font-sans font-semibold text-sm text-ink uppercase tracking-wider">
                      Voice note
                    </h2>
                  </div>
                  <audio
                    controls
                    className="w-full"
                    src={`data:${report.audio_mime ?? 'audio/ogg'};base64,${report.audio_base64}`}
                  />
                </div>
              )}
              {report.image_base64 && (
                <div className="bg-canvas border border-hairline rounded-xl p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <ImageIcon size={16} className="text-primary" />
                    <h2 className="font-sans font-semibold text-sm text-ink uppercase tracking-wider">
                      Image evidence
                    </h2>
                  </div>
                  <img
                    src={`data:${report.image_mime ?? 'image/jpeg'};base64,${report.image_base64}`}
                    alt="Submitted person evidence"
                    className="max-h-80 w-full rounded-lg object-contain bg-surface-soft border border-hairline"
                  />
                </div>
              )}
            </div>
          )}

          {/* Candidates */}
          {candidates.length > 0 && (
            <div className="space-y-4">
              <h2 className="font-sans font-semibold text-sm text-ink uppercase tracking-wider">
                {candidates.length} potential match{candidates.length !== 1 ? 'es' : ''} found
              </h2>
              {candidates.map((c) => (
                <ReviewCard key={c.id} c={c} />
              ))}
            </div>
          )}

          {candidates.length === 0 && (
            <div className="bg-surface-soft border border-hairline rounded-xl px-5 py-8 text-center">
              <p className="text-body-strong font-medium mb-1">No matches yet</p>
              <p className="text-sm text-muted-soft">
                The person is registered. Matching will run as more reports arrive.
              </p>
            </div>
          )}

          {/* Broadcast */}
          <div className="bg-surface-card border border-hairline rounded-xl p-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h2 className="font-sans font-semibold text-sm text-ink mb-0.5">
                  Broadcast to last-seen zone
                </h2>
                <p className="text-xs text-muted-soft">
                  Sends a WhatsApp alert to all operators in zones near{' '}
                  <strong>{person.last_seen_raw ?? 'the reported area'}</strong>.
                </p>
              </div>
              <button
                onClick={() => void handleBroadcast()}
                disabled={broadcasting || broadcastDone !== null}
                className="flex items-center gap-2 bg-primary hover:bg-primary-active text-on-dark text-sm font-medium px-5 py-2.5 rounded-md transition-colors disabled:opacity-50 shrink-0 min-h-[44px]"
              >
                <Radio size={15} />
                {broadcasting ? 'Broadcasting…' : broadcastDone ? 'Broadcast sent' : 'Broadcast alert'}
              </button>
            </div>
            {broadcastDone && (
              <p className="text-xs text-success mt-3">
                Sent to {broadcastDone.recipients} recipients across {broadcastDone.zones} zone
                {broadcastDone.zones !== 1 ? 's' : ''}.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
