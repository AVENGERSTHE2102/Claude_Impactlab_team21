'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { getReview, decide } from '@/lib/v2/api';
import type { Person, ReportRecord, ScoredCandidate } from '@/lib/types2';
import { ReviewCard } from '@/components/v2/ReviewCard';
import { CheckCircle2, ChevronRight, Image as ImageIcon, MessageSquareText, RefreshCw, Volume2 } from 'lucide-react';

type Finding = { report: ReportRecord; person: Person | null };

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function roleBadge(role: 'LOST' | 'FOUND') {
  return role === 'LOST'
    ? 'bg-error/10 text-error border-error/30'
    : 'bg-success/10 text-success border-success/30';
}

function mediaFor(report: ReportRecord): 'voice' | 'image' | 'text' {
  if (report.has_audio || report.audio_base64) return 'voice';
  if (report.has_image || report.image_base64) return 'image';
  return 'text';
}

export default function ReviewPage() {
  const [candidates, setCandidates] = useState<ScoredCandidate[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [operator, setOperator] = useState('Operator-1');

  const fetchReview = useCallback(async () => {
    try {
      const data = await getReview();
      setCandidates(data.candidates);
      setFindings(data.findings ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load review queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchReview();
    const id = setInterval(() => void fetchReview(), 5000);
    return () => clearInterval(id);
  }, [fetchReview]);

  async function handleDecide(id: string, decision: 'SAME' | 'DIFFERENT' | 'UNSURE') {
    await decide(id, decision, operator);
    // Optimistically remove decided card after a brief moment
    setTimeout(() => {
      setCandidates((prev) => prev.filter((c) => c.id !== id));
    }, 1200);
  }

  const undecided = candidates.filter((c) => !c.decision);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink tracking-tight mb-1">Review Queue</h1>
          <p className="text-sm text-muted">
            Latest parsed findings plus candidate pairs that require operator decision.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-soft shrink-0">Operator:</label>
            <input
              type="text"
              value={operator}
              onChange={(e) => setOperator(e.target.value)}
              className="bg-canvas border border-hairline rounded-md px-3 py-1.5 text-sm text-body-strong focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 w-36"
            />
          </div>
          <button
            onClick={() => void fetchReview()}
            className="flex items-center gap-1.5 text-xs bg-surface-card border border-hairline hover:bg-canvas text-body px-3 py-1.5 rounded-md transition-colors"
          >
            <RefreshCw size={12} />
            Refresh
          </button>
        </div>
      </div>

      {/* Count badge */}
      {!loading && !error && (
        <div className="flex items-center gap-2">
          <span
            className={`text-sm font-medium px-3 py-1 rounded-full border ${
              undecided.length > 0
                ? 'bg-accent-amber/10 text-accent-amber border-accent-amber/30'
                : 'bg-success/10 text-success border-success/30'
            }`}
          >
            {undecided.length} awaiting review
          </span>
          {candidates.length > undecided.length && (
            <span className="text-xs text-muted-soft">
              ({candidates.length - undecided.length} decided this session)
            </span>
          )}
          <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
          <span className="text-sm font-medium px-3 py-1 rounded-full border bg-primary/8 text-primary border-primary/25">
            {findings.length} latest finding{findings.length !== 1 ? 's' : ''}
          </span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-error/8 border border-error/25 rounded-lg px-4 py-3 text-sm text-error">
          {error}
        </div>
      )}

      {/* Loading skeletons */}
      {loading && (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="bg-surface-card border border-hairline rounded-xl h-48 animate-pulse"
            />
          ))}
        </div>
      )}

      {!loading && !error && findings.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-sans font-semibold text-sm uppercase tracking-wider text-muted">
              Latest findings
            </h2>
            <span className="text-xs text-muted-soft">Newest WhatsApp/operator intake</span>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {findings.map(({ report, person }) => {
              const media = mediaFor(report);
              const Icon = media === 'voice' ? Volume2 : media === 'image' ? ImageIcon : MessageSquareText;
              const highlights = report.normalized?.highlights ?? [];
              const href = person ? `/v2/case/${person.id}` : '/v2/review';
              return (
                <Link
                  key={report.id}
                  href={href}
                  className="block bg-canvas border border-hairline rounded-xl p-4 hover:bg-surface-soft transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-md bg-primary/8 text-primary border border-primary/20 shrink-0">
                      <Icon size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[10px] font-semibold border px-2 py-0.5 rounded-full ${roleBadge(report.intent)}`}>
                          {report.intent}
                        </span>
                        <span className="text-[10px] uppercase tracking-wider text-muted-soft">
                          {report.channel} · {media}
                        </span>
                        <span className="ml-auto text-[10px] text-muted-soft">{timeAgo(report.created_at)}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-body-strong truncate">
                            {person?.name_raw ?? report.normalized?.name ?? '(unnamed)'}
                          </p>
                          <p className="text-xs text-muted mt-0.5 line-clamp-2">
                            {report.normalized?.appearance || report.raw_text || report.voice_transcript || 'Media report received'}
                          </p>
                        </div>
                        <ChevronRight size={14} className="text-muted-soft mt-1 shrink-0" />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-muted-soft">
                        {[
                          person?.age_band,
                          person?.gender,
                          person?.language,
                          person?.last_seen_raw,
                        ].filter(Boolean).map((value) => (
                          <span key={String(value)} className="bg-surface-card border border-hairline px-1.5 py-0.5 rounded-full">
                            {value}
                          </span>
                        ))}
                      </div>
                      {highlights.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {highlights.slice(0, 4).map((h, i) => (
                            <span
                              key={`${h.label}-${i}`}
                              className={`text-[10px] border px-1.5 py-0.5 rounded-full ${
                                h.importance === 'high'
                                  ? 'bg-primary/8 border-primary/25 text-primary'
                                  : 'bg-surface-card border-hairline text-muted'
                              }`}
                            >
                              {h.label}: {h.value}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Empty state */}
      {!loading && !error && undecided.length === 0 && (
        <div className="text-center py-20 border border-hairline rounded-xl bg-surface-soft">
          <CheckCircle2 size={36} className="text-success mx-auto mb-3" />
          <p className="text-body-strong font-medium mb-1">Queue is clear</p>
          <p className="text-sm text-muted-soft">
            No candidate pairs need review right now. Polling every 5 s.
          </p>
        </div>
      )}

      {/* Cards */}
      {!loading && !error && undecided.length > 0 && (
        <div className="space-y-4">
          {undecided.map((c) => (
            <ReviewCard
              key={c.id}
              c={c}
              operator={operator}
              onDecide={(decision) => handleDecide(c.id, decision)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
