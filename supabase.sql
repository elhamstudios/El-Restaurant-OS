-- Run once in Supabase: SQL Editor -> New query -> paste -> Run
create table if not exists public.store (
  id   int primary key,
  data jsonb not null
);
alter table public.store enable row level security;  -- no public policies: only your server (service_role key) can read/write
