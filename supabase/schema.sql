-- SYNTAX Work Schedule — Supabase schema
-- Run this in the Supabase SQL editor (or via the CLI) once per project.

-- Per-user shifts. Times are stored as "HH:MM" strings to match the app model.
create table if not exists public.shifts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  title       text not null,
  day         text not null check (day in
                ('monday','tuesday','wednesday','thursday','friday','saturday','sunday')),
  start_time  text not null,
  end_time    text not null,
  notes       text not null default '',
  created_at  timestamptz not null default now()
);

create index if not exists shifts_user_id_idx on public.shifts (user_id);

-- Per-user reminder settings (one row per user).
create table if not exists public.reminder_settings (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  email        text not null default '',
  timezone     text not null default 'UTC',
  lead_minutes integer not null default 30,
  updated_at   timestamptz not null default now()
);

-- De-duplication log for sent reminders. Written only by the scheduled job
-- (service role), so no policies are added — RLS blocks anon/user access.
create table if not exists public.sent_reminders (
  key      text primary key,
  sent_at  timestamptz not null default now()
);

-- Row Level Security: every user can only see and modify their own rows.
alter table public.shifts enable row level security;
alter table public.sent_reminders enable row level security;
alter table public.reminder_settings enable row level security;

create policy "shifts are owner-only"
  on public.shifts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "settings are owner-only"
  on public.reminder_settings for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
