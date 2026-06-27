export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { processReport } from '../../../../../lib/ingest/pipeline';
import type { Role } from '../../../../../lib/types2';

export async function POST(req: Request) {
  try {
    const body = await req.json() as {
      from: string;
      text?: string;
      audioBase64?: string;
      imageBase64?: string;
      mimeType?: string;
      imageMimeType?: string;
      intent?: Role;
    };

    if (!body.from) {
      return Response.json({ error: 'from required' }, { status: 400 });
    }

    const { report, person, candidates } = await processReport({
      text: body.text,
      audioBase64: body.audioBase64,
      mimeType: body.mimeType,
      imageBase64: body.imageBase64,
      imageMimeType: body.imageMimeType,
      intent: body.intent,
      channel: 'whatsapp',
      from_handle: body.from,
      consent: true,
    });

    // Build a human-readable reply
    let reply: string;
    const top = candidates[0];

    if (top && top.fusion.score >= 0.5) {
      const loc = top.candidate.last_seen_raw ?? 'a nearby area';
      const conf = Math.round(top.fusion.score * 100);
      reply =
        `JeevSamveda Setu: Your report has been registered (ref: ${person.id.slice(0, 8)}). ` +
        `A possible match was found near ${loc} (${conf}% confidence). ` +
        `Please proceed to the nearest help center. Our team will contact you shortly.`;
    } else {
      reply =
        `JeevSamveda Setu: Your report has been registered (ref: ${person.id.slice(0, 8)}). ` +
        `We are searching for a match. You will be notified as soon as one is found. ` +
        `Stay near the help centers and keep your phone available.`;
    }

    const media = body.audioBase64 ? 'voice' : body.imageBase64 ? 'image' : 'text';

    return Response.json({
      reply,
      person_id: person.id,
      candidates: candidates.length,
      top: top?.fusion ?? null,
      media,
      highlights: report.normalized?.highlights ?? [],
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
