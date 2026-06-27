export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { runMatch } from '../../../../../lib/matching/index';

export async function POST(req: Request) {
  try {
    const body = await req.json() as { person_id: string };
    if (!body.person_id) {
      return Response.json({ error: 'person_id required' }, { status: 400 });
    }
    const candidates = await runMatch(body.person_id);
    return Response.json({ candidates });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
