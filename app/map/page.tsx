'use client';

import { useEffect, useState } from 'react';
import { getGeo } from '@/lib/v2/api';
import type { GeoResponse } from '@/lib/v2/api';
import { ZoneMap } from '@/components/v2/ZoneMap';
import { RefreshCw } from 'lucide-react';

export default function MapPage() {
  const [geo, setGeo] = useState<GeoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchGeo() {
    try {
      const data = await getGeo();
      setGeo(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load geo data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetchGeo();
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink tracking-tight mb-1">Zone Map</h1>
          <p className="text-sm text-muted">
            Nashik Kumbh pilgrimage zones, landmarks, police posts and chokepoints.
          </p>
        </div>
        <button
          onClick={() => void fetchGeo()}
          className="flex items-center gap-1.5 text-xs bg-surface-card border border-hairline hover:bg-canvas text-body px-3 py-1.5 rounded-md transition-colors"
        >
          <RefreshCw size={12} />
          Reload
        </button>
      </div>

      {/* Stats row */}
      {geo && (
        <div className="flex flex-wrap gap-3 text-xs text-muted">
          <span className="bg-surface-card border border-hairline rounded-full px-3 py-1">
            {geo.zones.length} zones
          </span>
          <span className="bg-surface-card border border-hairline rounded-full px-3 py-1">
            {geo.landmarks.length} landmarks
          </span>
          <span className="bg-surface-card border border-hairline rounded-full px-3 py-1">
            {geo.police.length} police posts
          </span>
          <span className="bg-surface-card border border-hairline rounded-full px-3 py-1">
            {geo.chokepoints.length} chokepoints
          </span>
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
        <div className="h-[560px] bg-surface-card border border-hairline rounded-xl animate-pulse" />
      )}

      {/* Map */}
      {!loading && geo && (
        <ZoneMap
          zones={geo.zones}
          landmarks={geo.landmarks}
          police={geo.police}
          chokepoints={geo.chokepoints}
        />
      )}

      {/* Zone table */}
      {geo && geo.zones.length > 0 && (
        <div className="bg-canvas border border-hairline rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-hairline bg-surface-soft">
                {['Zone ID', 'Name', 'Latitude', 'Longitude'].map((h) => (
                  <th
                    key={h}
                    className="text-left text-[10px] font-semibold uppercase tracking-wider text-muted-soft px-4 py-2.5"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {geo.zones.map((z) => (
                <tr key={z.id} className="border-b border-hairline last:border-b-0 hover:bg-surface-soft transition-colors">
                  <td className="px-4 py-2.5 font-mono text-xs text-muted-soft">{z.id}</td>
                  <td className="px-4 py-2.5 font-medium text-body-strong">{z.name}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-muted">{z.lat.toFixed(5)}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-muted">{z.lon.toFixed(5)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
