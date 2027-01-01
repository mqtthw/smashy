-- Optional reminder emails (round 1697). Safe to run twice.
--
-- A row means a member asked for emails about their locals: the day or two before an event they said they're going to, and
-- once a week when there's something in their city. No row: no emails. `token` is the key in each email's "stop" link,
-- so stopping needs no sign-in; like other keys it stays on the server, and no member can read or write this table.
--
--   weekly_sent_at:          when the weekly email last went out (or was looked at and had nothing to say).
--   event_rsvps.emailed_at:  when an event's reminder email went out (apart from reminded_at, the alert on Smashy).
--
-- Nothing here changes or deletes existing rows.

create table if not exists public.email_reminders (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  weekly_sent_at timestamptz
);
alter table public.email_reminders enable row level security;
revoke all on public.email_reminders from anon, authenticated;
-- No policies on purpose: only the server touches this table.

alter table public.event_rsvps add column if not exists emailed_at timestamptz;
