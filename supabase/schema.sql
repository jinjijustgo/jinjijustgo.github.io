-- Run this once inside your Supabase project's SQL Editor.
-- It sets up:
--   1. site_stats + increment_counter() RPC (starts cleanly at 0 -> first visitor sees 1)
--   2. guestbook table (direct public read/write with length limits)

create table if not exists public.site_stats (
  id integer primary key check (id = 1),
  visits bigint not null default 0
);

insert into public.site_stats (id, visits)
values (1, 0)
on conflict (id) do nothing;

alter table public.site_stats enable row level security;

drop policy if exists "Public can read site_stats" on public.site_stats;
create policy "Public can read site_stats"
  on public.site_stats for select
  to anon, authenticated
  using (true);

create or replace function public.increment_counter()
returns bigint
language sql
security definer
set search_path = public
as $$
  update public.site_stats
     set visits = visits + 1
   where id = 1
  returning visits;
$$;

grant execute on function public.increment_counter() to anon, authenticated;

create table if not exists public.guestbook (
  id bigint generated always as identity primary key,
  name text not null default '无名旅人' check (char_length(name) <= 24),
  message text not null check (char_length(message) between 1 and 300),
  created_at timestamptz not null default now()
);

alter table public.guestbook enable row level security;

drop policy if exists "Public can read guestbook" on public.guestbook;
create policy "Public can read guestbook"
  on public.guestbook for select
  to anon, authenticated
  using (true);

grant usage on schema public to anon, authenticated;
grant select on public.site_stats to anon, authenticated;
grant select, insert on public.guestbook to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

drop policy if exists "Public can insert guestbook" on public.guestbook;
create policy "Public can insert guestbook"
  on public.guestbook for insert
  to anon, authenticated
  with check (char_length(name) <= 24 and char_length(message) between 1 and 300);
