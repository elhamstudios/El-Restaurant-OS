-- Run once in Supabase: SQL Editor -> New query -> paste -> Run
create table if not exists public.store (
  id   int primary key,
  data jsonb not null
);
alter table public.store enable row level security;
-- The browser-facing Supabase roles must never read or write the application store.
revoke all on table public.store from public, anon, authenticated;
grant all on table public.store to service_role;
-- Do not create policies for anon or authenticated. The backend uses the service_role key
-- from its server-side environment only; never place that key in frontend code.
