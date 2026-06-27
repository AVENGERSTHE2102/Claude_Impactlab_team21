'use client';

import { useEffect, useState } from 'react';
import { getStats, getWaStatus } from '@/lib/v2/api';
import type { StatsResponse, WaStatusResponse } from '@/lib/v2/api';
import { StatCard } from '@/components/v2/StatCard';
import {
  MessageSquare,
  BrainCircuit,
  GitMerge,
  UserCheck,
  Wifi,
  WifiOff,
  RefreshCw,
} from 'lucide-react';

const HOW_IT_WORKS = [
  {
    step: '01',
    icon: <MessageSquare size={20} className="text-primary" />,
    title: 'WhatsApp / Voice in',
    desc: 'Pilgrims or operators send a text or voice message — any language — to the system WhatsApp number.',
  },
  {
    step: '02',
    icon: <BrainCircuit size={20} className="text-primary" />,
    title: 'Claude parses & fills gaps',
    desc: 'Claude extracts name, gender, age band, appearance, last-seen landmark and normalises it across languages.',
  },
  {
    step: '03',
    icon: <GitMerge size={20} className="text-primary" />,
    title: 'Probabilistic matching',
    desc: 'Fusion scoring combines phonetic name, appearance tags, zone proximity, age and mobile last-4 into a confidence band.',
  },
  {
    step: '04',
    icon: <UserCheck size={20} className="text-primary" />,
    title: 'Operator review & broadcast',
    desc: 'REVIEW-band pairs go to operators. Confirmed matches trigger a WhatsApp broadcast to the family and receiving centre.',
  },
];

export default function OverviewPage() {
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [wa, setWa] = useState<WaStatusResponse | null>(null);
  const [statsError, setStatsError] = useState(false);

  async function fetchAll() {
    try {
      const s = await getStats();
      setStats(s);
      setStatsError(false);
    } catch {
      setStatsError(true);
    }

    try {
      const w = await getWaStatus();
      setWa(w);
    } catch {
      setWa({ connected: false, qr: null, updated_at: null });
    }
  }

  useEffect(() => {
    void fetchAll();
    const id = setInterval(() => void fetchAll(), 5000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="space-y-10">
      {/* Hero */}
      <section>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="font-display text-4xl text-ink leading-tight tracking-tight mb-2">
              Cross-centre reunion for the phoneless,{' '}
              <span className="text-primary">over WhatsApp.</span>
            </h1>
            <p className="text-body max-w-2xl leading-relaxed">
              JeevSamveda Setu v2 matches LOST and FOUND reports across all pilgrimage centres using
              probabilistic record linkage — working even when names are unknown, languages differ
              and mobile numbers are absent.
            </p>
          </div>
          <div className="shrink-0">
            <WaStatusPanel wa={wa} />
          </div>
        </div>
      </section>

      {/* Stats */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-medium uppercase tracking-wider text-muted-soft">
            Live system stats
          </h2>
          <div className="flex items-center gap-2 text-xs text-muted-soft">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
            Updates every 5 s
          </div>
        </div>
        {statsError ? (
          <div className="bg-error/8 border border-error/25 rounded-lg px-4 py-3 text-sm text-error flex items-center gap-2">
            <RefreshCw size={14} />
            Unable to reach API — retrying…
          </div>
        ) : stats ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <StatCard label="Persons" value={stats.persons} />
            <StatCard label="Reports" value={stats.reports} />
            <StatCard label="Matches" value={stats.matches} accent="green" />
            <StatCard label="Review open" value={stats.review_open} accent="amber" />
            <StatCard label="Auto-merges" value={stats.auto_merges} accent="coral" />
            <StatCard label="Candidates" value={stats.candidates} />
            <StatCard label="Outbox" value={stats.outbox_pending} />
            <StatCard label="Ingest queue" value={stats.ingest_pending} />
            <StatCard label="Seeded" value={stats.seeded} sub="synthetic baseline" />
            <StatCard label="Runtime" value={stats.runtime_persons} sub="live ingest" />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {Array.from({ length: 10 }).map((_, i) => (
              <div
                key={i}
                className="bg-surface-card border border-hairline rounded-lg px-5 py-4 h-20 animate-pulse"
              />
            ))}
          </div>
        )}
      </section>

      {/* How it works */}
      <section>
        <h2 className="font-display text-2xl text-ink mb-5 tracking-tight">How it works</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {HOW_IT_WORKS.map((s) => (
            <div key={s.step} className="bg-surface-card border border-hairline rounded-xl p-5">
              <div className="flex items-center gap-3 mb-3">
                <span className="font-mono text-xs text-muted-soft">{s.step}</span>
                {s.icon}
              </div>
              <h3 className="font-sans font-semibold text-ink text-sm mb-1.5">{s.title}</h3>
              <p className="text-xs text-body leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function WaStatusPanel({ wa }: { wa: WaStatusResponse | null }) {
  if (!wa) {
    return (
      <div className="bg-surface-card border border-hairline rounded-xl px-4 py-3 w-48 animate-pulse h-20" />
    );
  }

  return (
    <div
      className={`bg-surface-card border rounded-xl px-4 py-3 w-52 ${
        wa.connected ? 'border-success/40' : 'border-hairline'
      }`}
    >
      <div className="flex items-center gap-2 mb-1">
        {wa.connected ? (
          <Wifi size={15} className="text-success" />
        ) : (
          <WifiOff size={15} className="text-muted-soft" />
        )}
        <span className="text-xs font-semibold text-ink">WhatsApp</span>
        <span
          className={`ml-auto text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded-full ${
            wa.connected
              ? 'bg-success/10 text-success'
              : 'bg-surface-soft text-muted-soft'
          }`}
        >
          {wa.connected ? 'Connected' : 'Offline'}
        </span>
      </div>
      {!wa.connected && wa.qr && (
        <div className="mt-2">
          <p className="text-[10px] text-muted-soft mb-1">Scan QR to connect:</p>
          <pre className="text-[8px] font-mono bg-canvas border border-hairline rounded p-1 overflow-auto leading-none whitespace-pre text-ink">
            {wa.qr}
          </pre>
        </div>
      )}
      {wa.connected && (
        <p className="text-xs text-muted-soft">
          Inbound messages are being processed
          {wa.updated_at ? ` · ${new Date(wa.updated_at).toLocaleTimeString()}` : ''}.
        </p>
      )}
    </div>
  );
}
