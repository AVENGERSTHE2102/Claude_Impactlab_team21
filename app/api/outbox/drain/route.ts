export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { pendingOutbox, markOutbox } from '../../../../../lib/store2';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({})) as { markSent?: boolean };
    const markSent = body.markSent !== false; // default true for demo

    const pending = pendingOutbox();

    if (markSent) {
      for (const item of pending) {
        markOutbox(item.id, 'SENT');
      }
    }

    return Response.json({ pending });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
