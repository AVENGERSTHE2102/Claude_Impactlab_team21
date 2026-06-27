export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { getCandidate, getPerson, updateCandidate, audit } from '../../../../../../lib/store2';
import { confirmMatch } from '../../../../../../lib/matching/index';

type Decision = 'SAME' | 'DIFFERENT' | 'UNSURE';

async function handleDecide(req: Request, id: string) {
  try {
    const body = await req.json() as { decision: Decision; operator?: string };
    const { decision, operator = 'operator' } = body;

    if (!decision || !['SAME', 'DIFFERENT', 'UNSURE'].includes(decision)) {
      return Response.json({ error: 'decision must be SAME | DIFFERENT | UNSURE' }, { status: 400 });
    }

    const c = getCandidate(id);
    if (!c) return Response.json({ error: 'candidate not found' }, { status: 404 });

    if (decision === 'SAME') {
      const query = getPerson(c.query_id);
      if (!query) return Response.json({ error: 'query person not found' }, { status: 404 });
      confirmMatch(query, c, 'operator', operator);
    } else {
      updateCandidate(id, { decision, decided_by: operator });
      audit({
        actor: operator,
        action: 'DECIDE',
        entity: 'candidate',
        entity_id: id,
        detail: { decision, query_id: c.query_id, candidate_id: c.candidate_id },
      });
    }

    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function PATCH(req: Request, ctx: { params: { id: string } }) {
  return handleDecide(req, ctx.params.id);
}

export async function POST(req: Request, ctx: { params: { id: string } }) {
  return handleDecide(req, ctx.params.id);
}
