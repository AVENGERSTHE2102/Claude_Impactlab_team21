export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { transcribeAndClean } from '../../../../lib/voice/index';

export async function POST(req: Request) {
  try {
    const body = await req.json() as { audioBase64: string; mimeType?: string };

    if (!body.audioBase64) {
      return Response.json({ error: 'audioBase64 required' }, { status: 400 });
    }

    const buf = Buffer.from(body.audioBase64, 'base64');
    const cleaned = await transcribeAndClean(buf, body.mimeType ?? 'audio/ogg');

    return Response.json(cleaned);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
