export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { allAudit } from '../../../../lib/store2';

export async function GET() {
  try {
    const entries = allAudit().slice(-200).reverse();
    return Response.json({ audit: entries });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
