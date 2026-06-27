# JeevSamveda Setu

WhatsApp-native missing-person reunion for Kumbh Nashik 2027.

## Stack

Next.js 14 App Router, TypeScript, Tailwind, Supabase/Postgres schema, Anthropic Claude, MapLibre, and a stateful WhatsApp WebJS worker.

## Setup

1. `npm install`
2. Add `.env.local` with `ANTHROPIC_API_KEY` and any optional provider keys.
3. For production persistence, run `supabase/schema.sql` in Supabase.
4. Seed demo data with `npm run seed`.
5. Start the app with `npm run dev`.
6. Start WhatsApp processing with `npm run worker`.

## Routes

- `/` — overview, live stats, WhatsApp status
- `/operator` — operator intake for text, voice, image, and broadcast
- `/review` — match review queue
- `/dashboard` — live registry
- `/case/[id]` — report, candidates, and audit trail
- `/map` — zones, landmarks, police stations, chokepoints

## API

- `/api/reports`
- `/api/review`
- `/api/stats`
- `/api/case/[id]`
- `/api/match/run`
- `/api/match/[id]/decide`
- `/api/wa/webhook`
- `/api/wa/status`
- `/api/outbox/drain`

## Deployment

Deploy the Next.js app as a Node web service and run `npm run worker` as a separate long-lived process. The worker uses WhatsApp WebJS and needs persistent storage for `.wwebjs_auth`; see [DEPLOYMENT.md](DEPLOYMENT.md) for Azure, VPS, and container notes.
