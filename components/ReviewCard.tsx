'use client';

import { useState } from 'react';
import { CheckCircle, XCircle, HelpCircle, MapPin, Clock } from 'lucide-react';
import type { ScoredCandidate } from '@/lib/types2';
import { ConfidenceBar } from './ConfidenceBar';
import { FieldDiff } from './FieldDiff';

interface ReviewCardProps {
  c: ScoredCandidate;
  onDecide?: (decision: 'SAME' | 'DIFFERENT' | 'UNSURE') => Promise<void>;
  operator?: string;
}

function roleBadge(role: 'LOST' | 'FOUND') {
  return role === 'LOST'
    ? 'bg-error/10 text-error border-error/30'
    : 'bg-success/10 text-success border-success/30';
}

export function ReviewCard({ c, onDecide }: ReviewCardProps) {
  const [deciding, setDeciding] = useState<string | null>(null);
  const [decided, setDecided] = useState<string | null>(c.decision ?? null);

  const adj = c.adjudication;

  async function handleDecide(decision: 'SAME' | 'DIFFERENT' | 'UNSURE') {
    if (!onDecide || deciding) return;
    setDeciding(decision);
    try {
      await onDecide(decision);
      setDecided(decision);
    } finally {
      setDeciding(null);
    }
  }

  return (
    <div
      className={`bg-canvas border rounded-xl overflow-hidden ${
        decided === 'SAME'
          ? 'border-success/40'
          : decided === 'DIFFERENT'
          ? 'border-error/30'
          : 'border-hairline'
      }`}
    >
      {/* Header */}
      <div className="bg-surface-card px-4 py-3 flex flex-wrap items-center gap-3 border-b border-hairline">
        {/* Role chips */}
        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-semibold border px-2.5 py-0.5 rounded-full ${roleBadge(c.query.role)}`}
          >
            {c.query.role === 'LOST' ? 'LOST' : 'FOUND'}
          </span>
          <span className="text-muted-soft text-xs">↔</span>
          <span
            className={`text-xs font-semibold border px-2.5 py-0.5 rounded-full ${roleBadge(c.candidate.role)}`}
          >
            {c.candidate.role === 'LOST' ? 'LOST' : 'FOUND'}
          </span>
        </div>

        {/* Confidence bar — fills remaining space */}
        <div className="flex-1 min-w-[180px]">
          <ConfidenceBar
            score={c.fusion.score}
            error_margin={c.fusion.error_margin}
            band={c.fusion.band}
          />
        </div>

        {/* Decision badge if already decided */}
        {decided && (
          <span
            className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
              decided === 'SAME'
                ? 'bg-success/10 text-success border-success/30'
                : decided === 'DIFFERENT'
                ? 'bg-error/10 text-error border-error/30'
                : 'bg-surface-card text-muted border-hairline'
            }`}
          >
            {decided === 'SAME' ? 'Confirmed match' : decided === 'DIFFERENT' ? 'Not a match' : 'Unsure'}
          </span>
        )}
      </div>

      {/* Field diff */}
      <div className="px-4 py-3">
        <FieldDiff
          features={c.fusion.features}
          a={c.query}
          b={c.candidate}
        />
      </div>

      {/* Claude reasoning */}
      {adj && (
        <div className="px-4 pb-3">
          <div className="bg-surface-soft border border-hairline rounded-lg p-3">
            <div className="flex items-start gap-2 mb-2">
              <span className="text-primary text-sm leading-none shrink-0 mt-0.5">✳</span>
              <p className="text-xs text-body-strong leading-relaxed">{adj.reasoning}</p>
            </div>
            {/* Agreeing fields */}
            {adj.agreeing_fields.length > 0 && (
              <div className="flex flex-wrap gap-1 mb-1">
                {adj.agreeing_fields.map((f) => (
                  <span
                    key={f}
                    className="text-[10px] bg-success/10 text-success border border-success/25 px-1.5 py-0.5 rounded-full"
                  >
                    {f}
                  </span>
                ))}
              </div>
            )}
            {/* Conflicting fields */}
            {adj.conflicting_fields.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {adj.conflicting_fields.map((f) => (
                  <span
                    key={f}
                    className="text-[10px] bg-error/10 text-error border border-error/25 px-1.5 py-0.5 rounded-full"
                  >
                    {f}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Block / match reason tags */}
      {c.block_reason.length > 0 && (
        <div className="px-4 pb-3 flex flex-wrap gap-1.5">
          <span className="text-[10px] text-muted-soft">Matched on:</span>
          {c.block_reason.map((r) => (
            <span
              key={r}
              className="text-[10px] bg-surface-card border border-hairline text-muted px-1.5 py-0.5 rounded-full"
            >
              {r}
            </span>
          ))}
        </div>
      )}

      {/* Location / time footer */}
      <div className="px-4 pb-2 flex flex-wrap gap-3 text-xs text-muted-soft">
        {(c.query.cluster ?? c.query.last_seen_raw) && (
          <span className="flex items-center gap-1">
            <MapPin size={11} />
            {c.query.cluster ?? c.query.last_seen_raw}
          </span>
        )}
        {c.query.reported_at && (
          <span className="flex items-center gap-1">
            <Clock size={11} />
            {new Date(c.query.reported_at).toLocaleString()}
          </span>
        )}
      </div>

      {/* Decision buttons */}
      {onDecide && !decided && (
        <div className="border-t border-hairline px-4 py-3 flex items-center gap-2">
          <button
            onClick={() => handleDecide('SAME')}
            disabled={deciding !== null}
            className="flex items-center gap-1.5 text-sm font-medium bg-success hover:opacity-90 text-on-dark px-4 py-2 rounded-md transition-opacity disabled:opacity-50 min-h-[40px]"
          >
            <CheckCircle size={15} />
            Confirm match
          </button>
          <button
            onClick={() => handleDecide('DIFFERENT')}
            disabled={deciding !== null}
            className="flex items-center gap-1.5 text-sm font-medium bg-error hover:opacity-90 text-on-dark px-4 py-2 rounded-md transition-opacity disabled:opacity-50 min-h-[40px]"
          >
            <XCircle size={15} />
            Not a match
          </button>
          <button
            onClick={() => handleDecide('UNSURE')}
            disabled={deciding !== null}
            className="flex items-center gap-1.5 text-sm font-medium bg-surface-card border border-hairline text-muted hover:text-body px-4 py-2 rounded-md transition-colors disabled:opacity-50 min-h-[40px]"
          >
            <HelpCircle size={15} />
            Unsure
          </button>
          {deciding && (
            <span className="text-xs text-muted-soft ml-1">Saving…</span>
          )}
        </div>
      )}
    </div>
  );
}
