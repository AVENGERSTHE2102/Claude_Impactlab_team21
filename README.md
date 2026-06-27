# JeevSamveda + BANDHU MESH — Kumbh Nashik 2027

Two layers of one safety system:

- **JeevSamveda** — a centralized, AI-assisted lost-person reunion app: family registration,
  Claude-powered intake triage, and a live command dashboard.
- **BANDHU MESH** (`/mesh`) — a browser **simulation** of the decentralized, *offline* BLE-mesh
  field layer: when the cellular network collapses under crowd load, separation alerts flood
  hop-by-hop through nearby devices to the parent — no network, no GPS, no server on the safety
  path. Simulated on **real Nashik Kumbh geography** (CCTV cameras → beacon poles, chokepoints →
  crowd hotspots, police stations → help points).

The two compose exactly as BANDHU's own architecture intends: the mesh is the offline field layer;
JeevSamveda is the *optional* command / enhancement layer above it.

## Stack

Next.js 14 (App Router) · TypeScript · Tailwind (Anthropic design tokens, see `Design.md`) ·
Supabase (Postgres + Realtime) · Anthropic Claude (`claude-sonnet-4-6`). The mesh engine is
dependency-free, deterministic TypeScript (`lib/simulation/`).

## The BANDHU MESH simulation (`/mesh`)

- **Engine** (`lib/simulation/`): seeded PRNG (deterministic runs), log-distance RSSI model,
  managed-flood relay with TTL + per-node dedup + randomized backoff, an **honest channel-collision
  model** (so density saturation emerges, not assumed), RSSI-sustained separation detection, and
  Dijkstra beacon-graph navigation.
- **Honest curves**: the **Benchmarks** tab shows delivery latency & success vs crowd density
  (a U-curve — sparse is unreliable, a sweet spot, then over-dense collapse) and success vs % nodes
  offline (tolerates loss until the mesh fragments). The **What it proves** tab states plainly what
  a simulation can and cannot establish (it cannot prove real-RF behaviour, battery, or human
  factors — those need field testing).
- **Integration**: a delivered separation can opportunistically mirror to a real `Case` on the
  command **Dashboard** (toggle in the controls). With no Supabase configured it **gracefully
  no-ops** — demonstrating the offline-first guarantee.

### Geo data pipeline

The real geography lives in three KML files in the repo root. They are parsed once at build time
into a compact `lib/geo/nashik.json` (committed) — no XML is parsed or shipped at runtime:

```bash
npx tsx scripts/parse-kml.ts   # regenerates lib/geo/nashik.json from the KMLs
```

## Setup

1. `npm install`
2. Create a Supabase project → put the URL + anon key in `.env.local`.
3. Run `supabase/schema.sql` in the Supabase SQL Editor.
4. Add your `ANTHROPIC_API_KEY` to `.env.local`.
5. `npm run dev` → http://localhost:3000

> The `/mesh` simulation runs **fully offline** with no credentials — open it directly. Supabase /
> Claude only power the optional command-layer features (dashboard, intake triage, case mirroring).

## Routes

- `/` — overview
- `/register` — family registration → Group Code + reunion node
- `/intake` — VaniSetu AI triage (Claude)
- `/dashboard` — live command dashboard
- `/mesh` — BANDHU MESH offline simulation (Live · Benchmarks · What it proves)

## Notes / caveats

- **No auth, no RLS.** Demo only — add Supabase Row Level Security + auth before any public deploy.
- The mesh `/mesh` page is a **proof of concept**: it proves the protocol logic and maps the
  density/failure behaviour under its modelling assumptions. It does **not** certify Kumbh-scale
  readiness (real RF, battery, and human-factors validation required).
