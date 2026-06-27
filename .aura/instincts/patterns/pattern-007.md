---
id: pattern-007
category: auth
language: unknown
score: 50
tags: [auth, react-hook-form]
---

## 컨텍스트
파일: README.md (Write 완료)

## 핵심 코드
```unknown
# JeevSamveda — Kumbh Nashik 2027

AI-powered lost-person reunion system. A family registers and gets a Group Code; a
volunteer describes a lost person in any language → Claude triages (language, severity,
reunion node, reassuring message); a live command dashboard tracks and closes cases.

## Stack

Next.js 14 (App Router) · TypeScript · Tailwind · Supabase (Postgres + Realtime) ·
Anthropic Claude (`claude-sonnet-4-6`).

## Setup

1. **Install deps** (already done if you scaffolded):
   ```bash
   npm install
   ```

2. **Create a Supabase project** at https://supabase.com → Project Settings → API:
   - Copy **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - Copy **anon public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

3. **Run the schema**: open the Supabase **SQL Editor** and paste the contents of
   [`supabase/schema.sql`](./supabase/schema.sql), then Run. This creates the
   `groups`, `cases`, and `reunion_nodes` tables, enables Realtime, and seeds nodes.

4. **Get an Anthropic API key** at https://console.anthropic.com → `ANTHROPIC_API_KEY`.

5. **Fill `.env.local`** with the three values (file already created with placeholders):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   ANTHROPIC_API_KEY=...
   ```

6. **Run**:
   ```bash
   npm run dev
   ```
   Open http://localhost:3000

## Demo flow

- `/register` — register a family → get a `COLOR-SHAPE-NNN` group code + reunion node.
- `/intake` — paste/click an example description → Claude triage result.
- `/dashboard` — live cases, color-coded by severity → "✅ Reunite" to close.

## Notes / caveats (demo build)

- **No auth, no RLS.** Tables are read/written via the anon key — fine for a hackathon
```

## 태그
- auth
- react-hook-form