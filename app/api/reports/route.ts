export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import * as store from '../../../../lib/store2';
import { processReport } from '../../../../lib/ingest/pipeline';
import type { Channel, ReportRecord, Role } from '../../../../lib/types2';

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
    const reports = store.allReports().slice(-50).reverse().map(stripHeavyReport);
    const persons = store.allPersons()
      .filter((p) => p.channel !== 'seed')
      .slice(-50)
      .reverse();
    return Response.json({ reports, persons });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json() as {
      text?: string;
      audioBase64?: string;
      mimeType?: string;
      imageBase64?: string;
      imageMimeType?: string;
      intent?: Role;
      channel?: Channel;
      from_handle?: string;
      consent?: boolean;
    };

    const result = await processReport({
      text: body.text,
      audioBase64: body.audioBase64,
      mimeType: body.mimeType,
      imageBase64: body.imageBase64,
      imageMimeType: body.imageMimeType,
      intent: body.intent,
      channel: body.channel ?? 'operator',
      from_handle: body.from_handle,
      consent: body.consent,
    });

    return Response.json(result, { status: 201 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
