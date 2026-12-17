-- Smashy, the automated assistant for support, social posts and escalations (docs/persona/, Matthew 2026-12-04:
-- "make Smashy actually run"). Four tables, all touched only by the server (no policies on purpose):
--
-- persona_settings  one row: the kill switch (`paused`) and the day Smashy may start sending on its own.
-- persona_inbox     every message Smashy has read: from the Gmail inbox, the help form, and the Discord
--                   #bug-reports / #feature-requests channels. One row per message, never read twice.
-- persona_drafts    everything Smashy wants to send or post. Matthew approves, edits or rejects each one in
--                   the private Discord channel #smashy-drafts (until 3 January 2027, every single one).
-- persona_log       everything that happened: drafts made, decisions, every send and post, escalations,
--                   pauses. Kept for Matthew's review.
--
-- Nothing here changes or deletes existing rows; safe to run again.

create table if not exists public.persona_settings (
  id smallint primary key default 1 check (id = 1),
  paused boolean not null default false,
  auto_send_from date not null default date '2027-01-04',
  updated_at timestamptz not null default now(),
  updated_by text check (char_length(updated_by) <= 80)
);
insert into public.persona_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.persona_inbox (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('gmail', 'help_form', 'discord')),
  external_id text not null check (char_length(external_id) between 1 and 200),
  thread_id text check (char_length(thread_id) <= 200), -- Gmail thread, or the Discord channel
  sender text check (char_length(sender) <= 320), -- an email address, a Discord user id, or the help form's contact
  sender_name text check (char_length(sender_name) <= 200),
  subject text check (char_length(subject) <= 500),
  body text not null default '' check (char_length(body) <= 20000),
  link text check (char_length(link) <= 500), -- where Matthew can open the original
  reply_to jsonb not null default '{}'::jsonb, -- what a reply needs (Message-ID, channel, message id)
  received_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'drafted', 'escalated', 'ignored')),
  created_at timestamptz not null default now(),
  unique (source, external_id)
);
create index if not exists persona_inbox_new_idx on public.persona_inbox (created_at) where status = 'new';

create table if not exists public.persona_drafts (
  id uuid primary key default gen_random_uuid(),
  inbox_id uuid references public.persona_inbox (id) on delete set null,
  target text not null check (target in ('gmail_reply', 'email', 'discord_reply', 'social')),
  platforms text[] not null default '{}' check (platforms <@ array['bluesky', 'x', 'reddit']::text[]),
  category text not null check (char_length(category) between 1 and 40),
  subject text check (char_length(subject) <= 300),
  body text not null check (char_length(body) between 1 and 4000),
  meta jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'sent', 'partly_sent', 'failed', 'held')),
  discord_message_id text check (char_length(discord_message_id) <= 40),
  decided_at timestamptz,
  sent_at timestamptz,
  error text check (char_length(error) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists persona_drafts_created_idx on public.persona_drafts (created_at desc);

create table if not exists public.persona_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  action text not null check (char_length(action) between 1 and 40),
  draft_id uuid references public.persona_drafts (id) on delete set null,
  inbox_id uuid references public.persona_inbox (id) on delete set null,
  target text check (char_length(target) <= 40),
  summary text not null check (char_length(summary) <= 1000),
  url text check (char_length(url) <= 500),
  detail jsonb not null default '{}'::jsonb
);
create index if not exists persona_log_at_idx on public.persona_log (at desc);

alter table public.persona_settings enable row level security;
alter table public.persona_inbox enable row level security;
alter table public.persona_drafts enable row level security;
alter table public.persona_log enable row level security;
revoke all on public.persona_settings from anon, authenticated;
revoke all on public.persona_inbox from anon, authenticated;
revoke all on public.persona_drafts from anon, authenticated;
revoke all on public.persona_log from anon, authenticated;
-- No policies on purpose: only the server touches these tables.
