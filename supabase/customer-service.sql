-- Atención al cliente. Ejecutar una vez en Supabase → SQL Editor. Se puede repetir sin perder datos.
-- RLS activado y sin políticas: solo entra la clave service_role del servidor.
create table if not exists public.cs_users (
  id               uuid primary key default gen_random_uuid(),
  username         text not null unique check (username ~ '^[a-z0-9._-]{3,30}$'),
  display_name     text not null check (char_length(display_name) between 1 and 60),
  password_hash    text not null,
  role             text not null default 'agent' check (role in ('admin', 'agent')),
  active           boolean not null default true,
  session_version  integer not null default 1,
  failed_logins    integer not null default 0,
  locked_until     timestamptz,
  created_at       timestamptz not null default now()
);

create table if not exists public.cs_settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

create table if not exists public.cs_cases (
  case_id     text primary key,
  status      text not null check (status in ('open', 'done')),
  updated_by  uuid references public.cs_users (id),
  updated_at  timestamptz not null default now()
);

create table if not exists public.cs_events (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  user_id     uuid references public.cs_users (id),
  user_name   text not null,
  action      text not null,
  case_id     text,
  order_id    text,
  request_id  uuid unique,
  result      text
);
create index if not exists cs_events_case_idx on public.cs_events (case_id, at desc);

insert into public.cs_settings (key, value) values ('send_mode', '{"mode": "off"}') on conflict (key) do nothing;

alter table public.cs_users    enable row level security;
alter table public.cs_settings enable row level security;
alter table public.cs_cases    enable row level security;
alter table public.cs_events   enable row level security;
revoke all on public.cs_users, public.cs_settings, public.cs_cases, public.cs_events from anon, authenticated;
grant all on public.cs_users, public.cs_settings, public.cs_cases, public.cs_events to service_role;
