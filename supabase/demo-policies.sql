-- DEMO ONLY — run this in the Supabase SQL Editor so the kiosk/volunteer flows
-- (/register, /intake) and the BANDHU MESH dashboard mirror can read/write via
-- the anon key without auth.
--
-- ⚠️  This opens the tables to anonymous read+write. DO NOT use in production.
--     Add real Row Level Security policies + authentication before any public
--     deployment. (See the "No auth, no RLS" caveat in README.md.)

alter table groups enable row level security;
alter table cases enable row level security;
alter table reunion_nodes enable row level security;

create policy "demo anon all on groups" on groups for all using (true) with check (true);
create policy "demo anon all on cases" on cases for all using (true) with check (true);
create policy "demo anon read reunion_nodes" on reunion_nodes for select using (true);
