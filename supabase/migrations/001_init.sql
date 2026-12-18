-- TrustLens storage schema. Run once in the Supabase SQL editor (or `supabase db push`).
-- Only the server talks to these tables, with the service-role key. RLS is on with no
-- policies, so the public anon key can read or write nothing.

create table if not exists public.reports (
  id          text primary key,
  created_at  timestamptz not null default now(),
  sha256      text not null,
  verdict     text not null,
  score       int  not null,
  data        jsonb not null
);
create index if not exists reports_sha256_idx on public.reports (sha256);

-- How often each exact file (by SHA-256) has been checked: a "recycled photo" signal.
create table if not exists public.file_hashes (
  sha256      text primary key,
  count       int  not null default 0,
  first_seen  timestamptz not null default now()
);

-- Free-tier quota. ip_hash is a salted SHA-256 of the client IP, never the raw IP.
create table if not exists public.daily_usage (
  ip_hash  text not null,
  day      date not null,
  count    int  not null default 0,
  primary key (ip_hash, day)
);

alter table public.reports     enable row level security;
alter table public.file_hashes enable row level security;
alter table public.daily_usage enable row level security;

-- Atomically records a check of a file and returns how often it was seen BEFORE this check.
create or replace function public.record_hash(p_sha256 text)
returns table (times_seen int, first_seen timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  insert into public.file_hashes as f (sha256, count)
  values (p_sha256, 1)
  on conflict (sha256) do update set count = f.count + 1
  returning f.count - 1, f.first_seen;
end;
$$;

-- Atomically takes one check from today's quota. Returns the remaining checks, or -1 if none were left.
create or replace function public.take_quota(p_ip_hash text, p_limit int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  used int;
begin
  insert into public.daily_usage as u (ip_hash, day, count)
  values (p_ip_hash, (now() at time zone 'utc')::date, 1)
  on conflict (ip_hash, day) do update set count = u.count + 1
  where u.count < p_limit
  returning u.count into used;

  if used is null then
    return -1;
  end if;
  return p_limit - used;
end;
$$;

-- Keep the RPCs server-only.
revoke all on function public.record_hash(text)     from public, anon, authenticated;
revoke all on function public.take_quota(text, int) from public, anon, authenticated;
grant execute on function public.record_hash(text)     to service_role;
grant execute on function public.take_quota(text, int) to service_role;

-- Optional housekeeping: old quota rows are useless after a day.
-- (Enable pg_cron in Supabase, then:)
-- select cron.schedule('trustlens-usage-cleanup', '17 3 * * *',
--   $$delete from public.daily_usage where day < (now() at time zone 'utc')::date - 2$$);
