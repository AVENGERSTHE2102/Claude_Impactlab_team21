export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { getWaRuntimeStatus, updateWaRuntimeStatus } from '../../../../../lib/store2';

const noStore = {
  headers: {
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  },
};

export async function GET() {
  try {
    return Response.json(getWaRuntimeStatus(), noStore);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json() as { connected?: boolean; qr?: string | null };
    const status = updateWaRuntimeStatus({
      connected: typeof body.connected === 'boolean' ? body.connected : undefined,
      qr: 'qr' in body ? (body.qr ?? null) : undefined,
    });
    return Response.json(status, noStore);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
