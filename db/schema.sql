-- TrustLens schema for plain Postgres (Neon). Safe to run more than once.
-- For Supabase, use supabase/migrations/001_init.sql instead (adds RLS and role grants).

create table if not exists reports (
  id          text primary key,
  created_at  timestamptz not null default now(),
  sha256      text not null,
  verdict     text not null,
  score       int  not null,
  data        jsonb not null
);
create index if not exists reports_sha256_idx on reports (sha256);

-- How often each exact file (by SHA-256) has been checked: a "recycled photo" signal.
create table if not exists file_hashes (
  sha256      text primary key,
  count       int  not null default 0,
  first_seen  timestamptz not null default now()
);

-- Free-tier quota. ip_hash is a salted SHA-256 of the client IP, never the raw IP.
create table if not exists daily_usage (
  ip_hash  text not null,
  day      date not null,
  count    int  not null default 0,
  primary key (ip_hash, day)
);
