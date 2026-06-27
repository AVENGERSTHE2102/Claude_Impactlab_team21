'use client';

import { useEffect, useRef, useState } from 'react';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Map as MLMap } from 'maplibre-gl';
import type { GeoZone, GeoLandmark, GeoPolice, GeoChokepoint } from '@/lib/v2/api';

interface ZoneMapProps {
  zones: GeoZone[];
  landmarks: GeoLandmark[];
  police: GeoPolice[];
  chokepoints: GeoChokepoint[];
}

const STYLE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_MAP_STYLE) ||
  'https://tiles.openfreemap.org/styles/liberty';

// Cluster → marker color
const CLUSTER_COLORS: Record<string, string> = {
  NASHIK: '#cc785c',
  TRIMBAK: '#5db8a6',
  OUTER: '#e8a55a',
};

type FC = GeoJSON.FeatureCollection;

function makeFC(
  points: Array<{ lon: number; lat: number }>,
  extraProps?: (i: number) => Record<string, unknown>,
): FC {
  return {
    type: 'FeatureCollection',
    features: points.map((p, i) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
      properties: extraProps ? extraProps(i) : {},
    })),
  };
}

export function ZoneMap({ zones, landmarks, police, chokepoints }: ZoneMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [selectedZone, setSelectedZone] = useState<GeoZone | null>(null);

  useEffect(() => {
    let cancelled = false;
    let map: MLMap | null = null;

    void import('maplibre-gl').then(({ default: maplibregl }) => {
      if (cancelled || !containerRef.current) return;

      map = new maplibregl.Map({
        container: containerRef.current,
        style: STYLE,
        center: [73.79, 20.0],
        zoom: 11,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      mapRef.current = map;

      map.on('load', () => {
        if (!map || cancelled) return;

        // --- Zones ---
        map.addSource('zones', {
          type: 'geojson',
          data: makeFC(zones, (i) => ({
            id: zones[i].id,
            name: zones[i].name,
          })),
        });
        map.addLayer({
          id: 'zones-circle',
          type: 'circle',
          source: 'zones',
          paint: {
            'circle-radius': 10,
            'circle-color': '#cc785c',
            'circle-opacity': 0.25,
            'circle-stroke-width': 2,
            'circle-stroke-color': '#cc785c',
          },
        });
        map.addLayer({
          id: 'zones-label',
          type: 'symbol',
          source: 'zones',
          layout: {
            'text-field': ['get', 'name'],
            'text-size': 11,
            'text-offset': [0, 1.6],
            'text-anchor': 'top',
          },
          paint: {
            'text-color': '#3d3d3a',
            'text-halo-color': '#faf9f5',
            'text-halo-width': 1.5,
          },
        });

        // --- Landmarks ---
        map.addSource('landmarks', {
          type: 'geojson',
          data: makeFC(landmarks, (i) => ({
            cluster: landmarks[i].cluster,
            name: landmarks[i].name,
          })),
        });
        map.addLayer({
          id: 'landmarks-circle',
          type: 'circle',
          source: 'landmarks',
          paint: {
            'circle-radius': 6,
            'circle-color': [
              'match',
              ['get', 'cluster'],
              'NASHIK', CLUSTER_COLORS.NASHIK,
              'TRIMBAK', CLUSTER_COLORS.TRIMBAK,
              'OUTER', CLUSTER_COLORS.OUTER,
              '#8e8b82',
            ],
            'circle-opacity': 0.8,
            'circle-stroke-width': 1,
            'circle-stroke-color': '#faf9f5',
          },
        });

        // --- Police ---
        map.addSource('police', {
          type: 'geojson',
          data: makeFC(police, (i) => ({ name: police[i].name })),
        });
        map.addLayer({
          id: 'police-circle',
          type: 'circle',
          source: 'police',
          paint: {
            'circle-radius': 7,
            'circle-color': '#5db8a6',
            'circle-stroke-width': 2,
            'circle-stroke-color': '#faf9f5',
          },
        });

        // --- Chokepoints ---
        map.addSource('chokepoints', {
          type: 'geojson',
          data: makeFC(chokepoints, (i) => ({ name: chokepoints[i].name })),
        });
        map.addLayer({
          id: 'chokepoints-circle',
          type: 'circle',
          source: 'chokepoints',
          paint: {
            'circle-radius': 7,
            'circle-color': '#e8a55a',
            'circle-opacity': 0.7,
            'circle-stroke-width': 1.5,
            'circle-stroke-color': '#e8a55a',
          },
        });

        // Zone click handler
        map.on('click', 'zones-circle', (e) => {
          const feat = e.features?.[0];
          if (!feat) return;
          const zoneId = feat.properties?.['id'] as number | undefined;
          const found = zones.find((z) => z.id === zoneId) ?? null;
          setSelectedZone(found);
        });
        map.on('mouseenter', 'zones-circle', () => {
          if (map) map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', 'zones-circle', () => {
          if (map) map.getCanvas().style.cursor = '';
        });

        if (!cancelled) setReady(true);
      });
    });

    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update sources when data changes after map is ready
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    // No dynamic updates needed — data is static geo
  }, [ready]);

  const _ = ready; // suppress lint

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className="h-[560px] w-full rounded-xl overflow-hidden border border-hairline"
      />

      {/* Legend */}
      <div className="absolute bottom-3 left-3 z-10 bg-canvas/90 backdrop-blur-sm border border-hairline rounded-lg px-3 py-2 flex flex-col gap-1">
        <p className="text-[9px] uppercase tracking-wider text-muted-soft font-medium mb-0.5">
          Legend
        </p>
        {[
          { c: '#cc785c', label: 'Zone' },
          { c: CLUSTER_COLORS.NASHIK, label: 'Nashik landmark' },
          { c: CLUSTER_COLORS.TRIMBAK, label: 'Trimbak landmark' },
          { c: CLUSTER_COLORS.OUTER, label: 'Outer landmark' },
          { c: '#5db8a6', label: 'Police station' },
          { c: '#e8a55a', label: 'Chokepoint' },
        ].map((l) => (
          <span key={l.label} className="flex items-center gap-1.5 text-[10px] text-muted">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: l.c }}
            />
            {l.label}
          </span>
        ))}
      </div>

      {/* Selected zone tooltip */}
      {selectedZone && (
        <div className="absolute top-3 left-3 z-10 bg-canvas border border-hairline rounded-lg px-3 py-2 shadow-sm">
          <p className="text-xs font-medium text-ink">{selectedZone.name}</p>
          <p className="text-[10px] text-muted-soft font-mono">
            Zone {selectedZone.id} · {selectedZone.lat.toFixed(4)}, {selectedZone.lon.toFixed(4)}
          </p>
          <button
            onClick={() => setSelectedZone(null)}
            className="text-[10px] text-muted hover:text-body mt-0.5"
          >
            dismiss
          </button>
        </div>
      )}
    </div>
  );
}
