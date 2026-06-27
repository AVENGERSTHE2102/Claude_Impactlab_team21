// Build-time KML parser. Reads the three Nashik Kumbh KML datasets and emits a
// compact lib/geo/nashik.json the app imports (no runtime XML / no 1MB shipped).
// Run with: npx tsx scripts/parse-kml.ts
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(process.cwd());

interface Pt { name: string; lon: number; lat: number; }

function placemarkBlocks(xml: string): string[] {
  return xml.split('<Placemark').slice(1);
}
function tag(block: string, t: string): string | null {
  const m = block.match(new RegExp(`<${t}>([^<]*)</${t}>`));
  return m ? m[1].trim() : null;
}
function firstCoords(block: string): string | null {
  const m = block.match(/<coordinates>([\s\S]*?)<\/coordinates>/);
  return m ? m[1].trim() : null;
}
function parsePoint(coordStr: string): { lon: number; lat: number } | null {
  const [lon, lat] = coordStr.split(',').map(Number);
  return Number.isFinite(lon) && Number.isFinite(lat) ? { lon, lat } : null;
}
function r6(n: number): number { return Math.round(n * 1e6) / 1e6; }

function readPoints(file: string, filter?: (name: string) => boolean): Pt[] {
  const xml = readFileSync(join(ROOT, file), 'utf8');
  const out: Pt[] = [];
  for (const b of placemarkBlocks(xml)) {
    if (!b.includes('<Point>')) continue;
    const name = tag(b, 'name') ?? '';
    if (filter && !filter(name)) continue;
    const c = firstCoords(b);
    if (!c) continue;
    const p = parsePoint(c);
    if (p) out.push({ name, lon: p.lon, lat: p.lat });
  }
  return out;
}

// ---- read datasets -------------------------------------------------------
const chokepoints = readPoints('nashik_kumbh_chokepoints_parking_map.kml')
  .filter((p) => p.name && p.name !== 'Nashik Kumbh Choke Points and Parking');
const police = readPoints('Police Stations.kml').filter((p) => p.name && p.name !== 'Police Stations');
const cameras = readPoints('CCTV Dataset.kml', (n) => /^Z\d+-C\d+$/.test(n));

// group cameras by zone number (Z<n>-C<m>)
const zoneMap = new Map<number, Pt[]>();
for (const cam of cameras) {
  const m = cam.name.match(/^Z(\d+)-C\d+$/);
  if (!m) continue;
  const z = Number(m[1]);
  const list = zoneMap.get(z) ?? [];
  list.push(cam);
  zoneMap.set(z, list);
}

function bbox(pts: { lon: number; lat: number }[]) {
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const p of pts) {
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
  }
  return { minLon, maxLon, minLat, maxLat };
}
function spanMeters(b: ReturnType<typeof bbox>) {
  const midLat = (b.minLat + b.maxLat) / 2;
  const w = (b.maxLon - b.minLon) * Math.cos((midLat * Math.PI) / 180) * 111320;
  const h = (b.maxLat - b.minLat) * 110540;
  return { w, h };
}

const zones = [...zoneMap.entries()]
  .map(([id, cams]) => {
    const b = bbox(cams);
    const span = spanMeters(b);
    return {
      id,
      name: `Zone ${id}`,
      cameras: cams.map((c: { lon: number; lat: number }) => ({ lon: r6(c.lon), lat: r6(c.lat) })),
      bbox: { minLon: r6(b.minLon), maxLon: r6(b.maxLon), minLat: r6(b.minLat), maxLat: r6(b.maxLat) },
      center: { lon: r6((b.minLon + b.maxLon) / 2), lat: r6((b.minLat + b.maxLat) / 2) },
      widthM: Math.round(span.w),
      heightM: Math.round(span.h),
      cameraCount: cams.length,
    };
  })
  .filter((z) => z.widthM > 50 && z.heightM > 50 && z.widthM < 8000 && z.heightM < 8000)
  .sort((a, b) => a.id - b.id);

const out = {
  generatedFrom: ['nashik_kumbh_chokepoints_parking_map.kml', 'Police Stations.kml', 'CCTV Dataset.kml'],
  chokepoints: chokepoints.map((c) => ({ name: c.name, lon: r6(c.lon), lat: r6(c.lat) })),
  police: police.map((p) => ({ name: p.name, lon: r6(p.lon), lat: r6(p.lat) })),
  zones,
};

mkdirSync(join(ROOT, 'lib', 'geo'), { recursive: true });
writeFileSync(join(ROOT, 'lib', 'geo', 'nashik.json'), JSON.stringify(out));

console.log(`chokepoints=${chokepoints.length} police=${police.length} cameras=${cameras.length} zones=${zones.length}`);
console.log('zone size samples (m):');
for (const z of zones.slice(0, 8)) console.log(`  ${z.name}: ${z.widthM} x ${z.heightM} m, ${z.cameraCount} cams`);
const med = zones.map((z) => Math.max(z.widthM, z.heightM)).sort((a, b) => a - b)[Math.floor(zones.length / 2)];
console.log('median zone max-dimension (m):', med);
