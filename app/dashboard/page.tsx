'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { getStats, getReports } from '@/lib/v2/api';
import type { StatsResponse } from '@/lib/v2/api';
import type { Person, ReportRecord } from '@/lib/types2';
import { StatCard } from '@/components/v2/StatCard';
import { RefreshCw, ChevronRight, Image as ImageIcon, MessageSquareText, Volume2 } from 'lucide-react';

function roleBadge(role: 'LOST' | 'FOUND') {
  return role === 'LOST'
    ? 'bg-error/10 text-error border-error/30'
    : 'bg-success/10 text-success border-success/30';
}

function statusBadge(status: Person['status']) {
  const map: Record<Person['status'], string> = {
    OPEN: 'bg-accent-amber/10 text-accent-amber border-accent-amber/30',
    MATCHED: 'bg-accent-teal/10 text-accent-teal border-accent-teal/30',
    REUNITED: 'bg-success/10 text-success border-success/30',
    CLOSED: 'bg-surface-card text-muted border-hairline',
  };
  return map[status];
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function DashboardPage() {
  const [persons, setPersons] = useState<Person[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const [reportsData, statsData] = await Promise.all([getReports(), getStats()]);
      setPersons(reportsData.persons);
      setReports(reportsData.reports);
      setStats(statsData);
      setLastUpdated(new Date());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load registry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
    const id = setInterval(() => void fetchAll(), 5000);
    return () => clearInterval(id);
  }, [fetchAll]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink tracking-tight mb-1">Live Registry</h1>
          <p className="text-sm text-muted">
            {lastUpdated
              ? `Last updated ${lastUpdated.toLocaleTimeString()}`
              : 'Loading…'}{' '}
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-success animate-pulse ml-1" />
          </p>
        </div>
        <button
          onClick={() => void fetchAll()}
          className="flex items-center gap-1.5 text-xs bg-surface-card border border-hairline hover:bg-canvas text-body px-3 py-1.5 rounded-md transition-colors"
        >
          <RefreshCw size={12} />
          Refresh
        </button>
      </div>

      {/* Stats bar */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Persons" value={stats.persons} />
          <StatCard label="Matches" value={stats.matches} accent="green" />
          <StatCard label="Review open" value={stats.review_open} accent="amber" />
          <StatCard label="Auto-merges" value={stats.auto_merges} accent="coral" />
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-error/8 border border-error/25 rounded-lg px-4 py-3 text-sm text-error">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="bg-surface-card border border-hairline rounded-xl overflow-hidden">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-12 border-b border-hairline last:border-b-0 animate-pulse bg-surface-soft"
            />
          ))}
        </div>
      )}

      {/* Table */}
      {!loading && reports.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-sans font-semibold text-sm uppercase tracking-wider text-muted">
            Live intake
          </h2>
          <div className="grid gap-3 lg:grid-cols-2">
            {reports.slice(0, 6).map((r) => {
              const media = r.has_audio || r.audio_base64
                ? 'voice'
                : r.has_image || r.image_base64
                ? 'image'
                : 'text';
              const Icon = media === 'voice' ? Volume2 : media === 'image' ? ImageIcon : MessageSquareText;
              const highlights = r.normalized?.highlights ?? [];
              return (
                <Link
                  key={r.id}
                  href={r.person_id ? `/v2/case/${r.person_id}` : '/v2/dashboard'}
                  className="block bg-canvas border border-hairline rounded-xl p-4 hover:bg-surface-soft transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-md bg-primary/8 text-primary border border-primary/20 shrink-0">
                      <Icon size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[10px] font-semibold border px-2 py-0.5 rounded-full ${roleBadge(r.intent)}`}>
                          {r.intent}
                        </span>
                        <span className="text-[10px] uppercase tracking-wider text-muted-soft">
                          {r.channel} · {media}
                        </span>
                        <span className="ml-auto text-[10px] text-muted-soft">{timeAgo(r.created_at)}</span>
                      </div>
                      <p className="text-sm text-body-strong line-clamp-2">
                        {r.normalized?.appearance || r.raw_text || r.voice_transcript || 'Media report received'}
                      </p>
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

      {!loading && !error && persons.length === 0 && (
        <div className="text-center py-20 border border-hairline rounded-xl bg-surface-soft">
          <p className="text-body-strong font-medium mb-1">No persons registered yet</p>
          <p className="text-sm text-muted-soft">
            Go to <Link href="/v2/operator" className="text-primary underline">Operator</Link> to register a person.
          </p>
        </div>
      )}

      {!loading && persons.length > 0 && (
        <div className="bg-canvas border border-hairline rounded-xl overflow-x-auto">
          <table className="w-full text-sm min-w-[700px]">
            <thead>
              <tr className="border-b border-hairline bg-surface-soft">
                {['Role', 'Name', 'Age / Gender / Language', 'Last seen', 'Cluster', 'Status', 'Reported', ''].map(
                  (h) => (
                    <th
                      key={h}
                      className="text-left text-[10px] font-semibold uppercase tracking-wider text-muted-soft px-4 py-2.5 first:pl-4"
                    >
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {persons.map((p) => (
                <tr
                  key={p.id}
                  className="border-b border-hairline last:border-b-0 hover:bg-surface-soft transition-colors"
                >
                  <td className="px-4 py-3">
                    <span
                      className={`text-[10px] font-semibold border px-2 py-0.5 rounded-full ${roleBadge(p.role)}`}
                    >
                      {p.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-body-strong max-w-[140px] truncate">
                    {p.name_raw ?? <span className="text-muted-soft italic">(unnamed)</span>}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted">
                    {[p.age_band, p.gender, p.language].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted max-w-[120px] truncate">
                    {p.last_seen_raw ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted">{p.cluster ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-[10px] font-medium border px-2 py-0.5 rounded-full ${statusBadge(p.status)}`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-soft">{timeAgo(p.reported_at)}</td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/v2/case/${p.id}`}
                      className="flex items-center gap-0.5 text-xs text-primary hover:text-primary-active transition-colors"
                    >
                      View <ChevronRight size={12} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
