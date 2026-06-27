export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import * as store from '../../../../lib/store2';

export async function GET() {
  try {
    return Response.json(store.stats());
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
