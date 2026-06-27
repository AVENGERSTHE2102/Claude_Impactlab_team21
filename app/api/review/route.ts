export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { allReports, getPerson, reviewQueue } from '../../../../lib/store2';
import { enrichCandidate } from '../../../../lib/ingest/enrich';
import type { ReportRecord } from '../../../../lib/types2';

function stripHeavyReport(r: ReportRecord): ReportRecord {
  return {
    ...r,
    has_audio: Boolean(r.audio_base64),
    has_image: Boolean(r.image_base64),
    audio_base64: null,
    image_base64: null,
  };
}

export async function GET() {
  try {
    const candidates = reviewQueue()
      .map(enrichCandidate)
      .filter(Boolean);
    const findings = allReports()
      .slice(-12)
      .reverse()
      .map((report) => ({
        report: stripHeavyReport(report),
        person: report.person_id ? getPerson(report.person_id) ?? null : null,
      }));
    return Response.json({ candidates, findings });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
