export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { getPerson, recipientsForZones, enqueueOutbox, audit } from '../../../../lib/store2';
import { resolveLandmark, ZONE_ADJACENCY } from '../../../../lib/gazetteer/index';

export async function POST(req: Request) {
  try {
    const body = await req.json() as {
      person_id?: string;
      zone_id?: number;
      last_seen?: string;
      message: string;
    };

    if (!body.message) {
      return Response.json({ error: 'message required' }, { status: 400 });
    }

    // Resolve zone set
    let zoneIds: number[] = [];

    if (body.person_id) {
      const person = getPerson(body.person_id);
      if (person?.zone_id != null) {
        zoneIds = [person.zone_id, ...(ZONE_ADJACENCY[person.zone_id] ?? [])];
      }
    } else if (body.last_seen) {
      const resolved = resolveLandmark(body.last_seen);
      if (resolved) {
        zoneIds = [resolved.zone_id, ...resolved.adjacent_zones];
      }
    } else if (body.zone_id != null) {
      zoneIds = [body.zone_id, ...(ZONE_ADJACENCY[body.zone_id] ?? [])];
    }

    // Deduplicate
    zoneIds = [...new Set(zoneIds)];

    const recipients = recipientsForZones(zoneIds);
    const queued: string[] = [];

    for (const r of recipients) {
      const item = enqueueOutbox('whatsapp', r.handle, body.message);
      queued.push(item.id);
    }

    audit({
      actor: 'system',
      action: 'BROADCAST',
      entity: 'zones',
      entity_id: null,
      detail: { zones: zoneIds, recipients: recipients.length, queued: queued.length },
    });

    return Response.json({ zones: zoneIds, recipients: recipients.length, queued: queued.length });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
