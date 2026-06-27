export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { getPerson, getReport, getCandidatesForQuery, allAudit } from '../../../../../lib/store2';
import { enrichCandidate } from '../../../../../lib/ingest/enrich';

export async function GET(_req: Request, ctx: { params: { id: string } }) {
  try {
    const { id } = ctx.params;
    const person = getPerson(id);
    if (!person) return Response.json({ error: 'person not found' }, { status: 404 });
    const report = getReport(person.report_id) ?? null;

    const candidates = getCandidatesForQuery(id)
      .map(enrichCandidate)
      .filter(Boolean);

    const auditEntries = allAudit().filter((a) => a.entity_id === id);

    return Response.json({ person, report, candidates, audit: auditEntries });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
