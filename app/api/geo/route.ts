export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { ZONE_CENTROIDS, allLandmarks } from '../../../../lib/gazetteer/index';
import nashik from '../../../../lib/geo/nashik.json';

export async function GET() {
  try {
    const { police, chokepoints } = nashik as {
      police: { name: string; lon: number; lat: number }[];
      chokepoints: { name: string; lon: number; lat: number }[];
    };

    return Response.json({
      zones: ZONE_CENTROIDS,
      landmarks: allLandmarks(),
      police,
      chokepoints,
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
