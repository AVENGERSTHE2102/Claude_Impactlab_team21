/**
 * Gazetteer: resolves free-text last-seen landmarks → {lon,lat,cluster,zone,adjacency}
 * using the 20 hand-geocoded LANDMARKS and the 32 administrative zones (centroids
 * computed from CCTV camera positions in lib/geo/nashik.json).
 *
 * This is the geographic backbone of the location matching feature and of
 * zone-targeted broadcast. Everything is computed once at module load.
 */

import nashik from '../geo/nashik.json';
import { LANDMARKS, type Landmark } from './landmarks';
import { normalizeName } from '../matching/phonetics';
import type { LandmarkResolution } from '../types2';

interface ZoneRaw {
  id: number;
  name: string;
  cameras?: { lon: number; lat: number }[];
}

const ZONES = (nashik as { zones: ZoneRaw[] }).zones || [];

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

export function haversineKm(aLon: number, aLat: number, bLon: number, bLat: number): number {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLon = ((bLon - aLon) * Math.PI) / 180;
  const la1 = (aLat * Math.PI) / 180;
  const la2 = (bLat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// ---------------------------------------------------------------------------
// Zone centroids + adjacency (computed once)
// ---------------------------------------------------------------------------

export interface ZoneCentroid { id: number; name: string; lon: number; lat: number }

export const ZONE_CENTROIDS: ZoneCentroid[] = ZONES.map((z) => {
  const cams = z.cameras || [];
  if (cams.length === 0) return { id: z.id, name: z.name, lon: NaN, lat: NaN };
  const lon = cams.reduce((s, c) => s + c.lon, 0) / cams.length;
  const lat = cams.reduce((s, c) => s + c.lat, 0) / cams.length;
  return { id: z.id, name: z.name, lon, lat };
}).filter((z) => Number.isFinite(z.lon) && Number.isFinite(z.lat));

/** Adjacency: zones whose centroids are within 2.0 km, plus always the nearest 3. */
const ADJ_KM = 2.0;
export const ZONE_ADJACENCY: Record<number, number[]> = {};
for (const a of ZONE_CENTROIDS) {
  const dists = ZONE_CENTROIDS
    .filter((b) => b.id !== a.id)
    .map((b) => ({ id: b.id, km: haversineKm(a.lon, a.lat, b.lon, b.lat) }))
    .sort((x, y) => x.km - y.km);
  const near = new Set<number>();
  for (const d of dists) {
    if (d.km <= ADJ_KM || near.size < 3) near.add(d.id);
    if (d.km > ADJ_KM && near.size >= 3) break;
  }
  ZONE_ADJACENCY[a.id] = [...near];
}

export function nearestZone(lon: number, lat: number): ZoneCentroid | null {
  let best: ZoneCentroid | null = null;
  let bestKm = Infinity;
  for (const z of ZONE_CENTROIDS) {
    const km = haversineKm(lon, lat, z.lon, z.lat);
    if (km < bestKm) { bestKm = km; best = z; }
  }
  return best;
}

export function zonesAdjacent(a: number | null, b: number | null): boolean {
  if (a == null || b == null) return false;
  if (a === b) return true;
  return (ZONE_ADJACENCY[a] || []).includes(b);
}

// ---------------------------------------------------------------------------
// Landmark resolution
// ---------------------------------------------------------------------------

function findLandmark(raw: string): Landmark | null {
  const q = normalizeName(raw);
  if (!q) return null;
  // exact / alias match
  for (const lm of LANDMARKS) {
    if (normalizeName(lm.name) === q) return lm;
    if (lm.aliases?.some((a) => normalizeName(a) === q)) return lm;
  }
  // substring (either direction) — "near ramkund steps" → Ramkund Ghat
  for (const lm of LANDMARKS) {
    const keys = [lm.name, ...(lm.aliases || [])].map(normalizeName);
    if (keys.some((k) => k && (q.includes(k) || k.includes(q)))) return lm;
  }
  // token overlap fallback
  const qt = new Set(q.split(/\s+/));
  let best: { lm: Landmark; score: number } | null = null;
  for (const lm of LANDMARKS) {
    const kt = normalizeName(lm.name).split(/\s+/);
    const overlap = kt.filter((t) => qt.has(t)).length;
    if (overlap > 0 && (!best || overlap > best.score)) best = { lm, score: overlap };
  }
  return best?.lm || null;
}

const resolveCache = new Map<string, LandmarkResolution | null>();

export function resolveLandmark(raw: string | null | undefined): LandmarkResolution | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  if (resolveCache.has(key)) return resolveCache.get(key)!;

  const lm = findLandmark(raw);
  let res: LandmarkResolution | null = null;
  if (lm) {
    const z = nearestZone(lm.lon, lm.lat);
    res = {
      name: lm.name,
      lon: lm.lon,
      lat: lm.lat,
      cluster: lm.cluster,
      zone_id: z?.id ?? -1,
      adjacent_zones: z ? ZONE_ADJACENCY[z.id] || [] : [],
      matched: true,
    };
  }
  resolveCache.set(key, res);
  return res;
}

/** List landmarks (for UI dropdowns / map seeding). */
export function allLandmarks(): Landmark[] {
  return LANDMARKS;
}
