-- A weekly post of an area's Smash events in a Discord channel (round 1685). Safe to run twice.
--
-- Someone who runs a Discord server makes a webhook link for one channel and pastes it on /events/discord with an area.
-- Every Monday the daily job posts that area's week there. A webhook link is a key to the channel, so, like
-- hosted_webhooks, no member can read or write this table: the site saves and uses it on the server and never shows it.
--
--   url:         the webhook link, one post per channel link. Only Discord's own addresses are accepted.
--   region:      "US-TX"; city: a city's part of its address ("houston"), or null for the whole region.
--   game:        one game, or null for all of them.
--   last_run_at: when this channel was last seen to (a quiet week counts, though nothing is posted).
--
-- Nothing here changes or deletes existing rows.

create table if not exists public.discord_locals (
  id uuid primary key default gen_random_uuid(),
  url text not null unique check (url ~ '^https://(discord|discordapp)\.com/api/webhooks/[0-9]{5,25}/[A-Za-z0-9_-]{20,120}$'),
  region text not null check (region ~ '^[A-Z]{2}(-[A-Z]{2})?$'),
  city text check (char_length(city) between 1 and 80),
  game text check (game ~ '^[a-z0-9]{2,20}$'),
  lang text not null default 'en' check (lang in ('en', 'es', 'fr', 'ja')),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_run_at timestamptz
);
create index if not exists discord_locals_created_by_idx on public.discord_locals (created_by);

alter table public.discord_locals enable row level security;
revoke all on public.discord_locals from anon, authenticated;
-- No policies on purpose: only the server touches this table.
