'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { getCase } from '@/lib/v2/api';
import type { CaseResponse } from '@/lib/v2/api';
import { ReviewCard } from '@/components/v2/ReviewCard';
import { HighlightedTranscript } from '@/components/v2/HighlightedTranscript';
import { ArrowLeft, Clock, Image as ImageIcon, MapPin, User, Volume2 } from 'lucide-react';

function ActionBadge({ action }: { action: string }) {
  const map: Record<string, string> = {
    INGEST: 'bg-surface-card text-muted border-hairline',
    MATCH_RUN: 'bg-accent-teal/10 text-accent-teal border-accent-teal/30',
    AUTO_MERGE: 'bg-success/10 text-success border-success/30',
    DECIDE: 'bg-primary/10 text-primary border-primary/30',
    BROADCAST: 'bg-accent-amber/10 text-accent-amber border-accent-amber/30',
    NOTIFY: 'bg-accent-teal/10 text-accent-teal border-accent-teal/30',
    REDACT: 'bg-error/10 text-error border-error/30',
  };
  const cls = map[action] ?? 'bg-surface-card text-muted border-hairline';
  return (
    <span className={`text-[10px] font-semibold uppercase tracking-wider border px-2 py-0.5 rounded-full ${cls}`}>
      {action}
    </span>
  );
}

export default function CasePage() {
  const params = useParams();
  const id = typeof params.id === 'string' ? params.id : Array.isArray(params.id) ? params.id[0] : '';

  const [data, setData] = useState<CaseResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchCase = useCallback(async () => {
    if (!id) return;
    try {
      const res = await getCase(id);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load case.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void fetchCase();
  }, [fetchCase]);

  const person = data?.person;
  const report = data?.report;
  const candidates = data?.candidates ?? [];
  const audit = data?.audit ?? [];

  return (
    <div className="space-y-6">
      {/* Back */}
      <Link
        href="/v2/dashboard"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-body transition-colors"
      >
        <ArrowLeft size={14} /> Registry
      </Link>

      {/* Loading */}
      {loading && (
        <div className="space-y-4">
          <div className="bg-surface-card border border-hairline rounded-xl h-40 animate-pulse" />
          <div className="bg-surface-card border border-hairline rounded-xl h-60 animate-pulse" />
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="bg-error/8 border border-error/25 rounded-lg px-4 py-3 text-sm text-error">
          {error}
        </div>
      )}

      {/* Person detail card */}
      {person && (
        <div className="bg-canvas border border-hairline rounded-xl p-6">
          <div className="flex items-start justify-between gap-4 mb-4 flex-wrap">
            <div className="flex items-center gap-2">
              <User size={16} className="text-primary" />
              <h1 className="font-display text-2xl text-ink tracking-tight">
                {person.name_raw ?? '(unnamed)'}
              </h1>
              <span
                className={`text-xs font-semibold border px-2.5 py-0.5 rounded-full ${
                  person.role === 'LOST'
                    ? 'bg-error/10 text-error border-error/30'
                    : 'bg-success/10 text-success border-success/30'
                }`}
              >
                {person.role}
              </span>
            </div>
            <span
              className={`text-xs font-medium border px-2.5 py-0.5 rounded-full ${
                person.status === 'REUNITED'
                  ? 'bg-success/10 text-success border-success/30'
                  : person.status === 'MATCHED'
                  ? 'bg-accent-teal/10 text-accent-teal border-accent-teal/30'
                  : 'bg-accent-amber/10 text-accent-amber border-accent-amber/30'
              }`}
            >
              {person.status}
            </span>
          </div>

          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
            {(
              [
                ['Gender', person.gender ?? '—'],
                ['Age band', person.age_band ?? '—'],
                ['Language', person.language ?? '—'],
                ['Cluster', person.cluster ?? '—'],
                ['Zone', person.zone_id !== null ? `Zone ${person.zone_id}` : '—'],
                ['Channel', person.channel],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-muted-soft">{k}</dt>
                <dd className="font-medium text-body-strong mt-0.5">{v}</dd>
              </div>
            ))}
          </dl>

          {person.appearance_text && (
            <div className="mt-4">
              <dt className="text-xs text-muted-soft mb-1">Appearance</dt>
              <dd className="text-sm text-body bg-surface-soft border border-hairline rounded-lg px-3 py-2 leading-relaxed">
                {person.appearance_text}
              </dd>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted-soft">
            {person.last_seen_raw && (
              <span className="flex items-center gap-1">
                <MapPin size={11} /> {person.last_seen_raw}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Clock size={11} /> {new Date(person.reported_at).toLocaleString()}
            </span>
          </div>

          {/* Appearance tags */}
          {person.appearance_tags && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {Object.entries(person.appearance_tags)
                .filter(([, v]) => v !== null && v !== undefined)
                .flatMap(([k, v]) =>
                  Array.isArray(v)
                    ? (v as string[]).map((val) => `${k}: ${val}`)
                    : [`${k}: ${String(v)}`],
                )
                .map((tag) => (
                  <span
                    key={tag}
                    className="text-[10px] bg-surface-card border border-hairline text-muted px-2 py-0.5 rounded-full"
                  >
                    {tag}
                  </span>
                ))}
            </div>
          )}
        </div>
      )}

      {report && (
        <div className="bg-surface-soft border border-hairline rounded-xl p-5">
          <h2 className="font-sans font-semibold text-sm uppercase tracking-wider text-muted mb-3">
            Original intake
          </h2>
          <HighlightedTranscript
            original={report.voice_transcript ?? report.raw_text ?? undefined}
            translated_en={report.raw_text ?? undefined}
            highlights={report.normalized?.highlights ?? []}
          />

          {(report.audio_base64 || report.image_base64) && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {report.audio_base64 && (
                <div className="bg-canvas border border-hairline rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                    <Volume2 size={14} /> Voice note
                  </div>
                  <audio
                    controls
                    className="w-full"
                    src={`data:${report.audio_mime ?? 'audio/ogg'};base64,${report.audio_base64}`}
                  />
                </div>
              )}
              {report.image_base64 && (
                <div className="bg-canvas border border-hairline rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                    <ImageIcon size={14} /> Image evidence
                  </div>
                  <img
                    src={`data:${report.image_mime ?? 'image/jpeg'};base64,${report.image_base64}`}
                    alt="Submitted person evidence"
                    className="max-h-80 w-full rounded-md object-contain bg-surface-soft border border-hairline"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Candidates */}
      {!loading && candidates.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-sans font-semibold text-sm uppercase tracking-wider text-muted">
            {candidates.length} candidate match{candidates.length !== 1 ? 'es' : ''}
          </h2>
          {candidates.map((c) => (
            <ReviewCard key={c.id} c={c} />
          ))}
        </section>
      )}

      {/* Audit trail */}
      {!loading && audit.length > 0 && (
        <section>
          <h2 className="font-sans font-semibold text-sm uppercase tracking-wider text-muted mb-3">
            Audit trail ({audit.length} events)
          </h2>
          <div className="relative">
            {/* Timeline line */}
            <div className="absolute left-[19px] top-0 bottom-0 w-px bg-hairline" />
            <ol className="space-y-3 pl-10">
              {audit.map((entry) => (
                <li key={entry.id} className="relative">
                  {/* Dot */}
                  <span className="absolute -left-7 top-1.5 h-2.5 w-2.5 rounded-full bg-surface-card border-2 border-hairline" />
                  <div className="bg-surface-soft border border-hairline rounded-lg px-3 py-2">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <ActionBadge action={entry.action} />
                      <span className="text-xs text-muted-soft font-mono">{entry.actor}</span>
                      <span className="ml-auto text-[10px] text-muted-soft">
                        {new Date(entry.created_at).toLocaleString()}
                      </span>
                    </div>
                    {Object.keys(entry.detail).length > 0 && (
                      <pre className="text-[10px] font-mono text-muted bg-canvas border border-hairline rounded p-1.5 overflow-x-auto mt-1">
                        {JSON.stringify(entry.detail, null, 2)}
                      </pre>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {!loading && audit.length === 0 && person && (
        <section>
          <h2 className="font-sans font-semibold text-sm uppercase tracking-wider text-muted mb-2">
            Audit trail
          </h2>
          <p className="text-sm text-muted-soft">No audit entries recorded yet.</p>
        </section>
      )}
    </div>
  );
}
