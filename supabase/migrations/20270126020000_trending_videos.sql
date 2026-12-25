-- Trending videos (round 1642, Matthew's brother's idea): full-length Smash videos from the last week that are
-- gaining views fastest on YouTube, for /videos. Collected by the server every few hours from the YouTube channels
-- Reels already follows (source 'channel') and from one YouTube search per game (source 'search').
--   * Server-only: the site reads and writes it with its secret key. Nothing here is personal.
--   * A hidden video stays hidden while it is collected again; a blocked channel is a blocked reel_channels row.
--   * Rows older than a week are deleted by the collector, well inside YouTube's 30-day rule for its data.
-- Safe to run twice.

create table if not exists public.trending_videos (
  video_id text primary key check (video_id ~ '^[A-Za-z0-9_-]{6,20}$'),
  game text not null check (game in ('melee', 'ultimate', 'pplus', 'smash64', 'brawl', 'smash4')),
  channel_id text not null,
  channel_name text not null default '',
  title text not null default '',
  views bigint not null default 0,
  duration integer,
  thumbnail_url text,
  published_at timestamptz not null,
  source text not null check (source in ('channel', 'search')),
  hidden boolean not null default false,
  fetched_at timestamptz not null default now()
);
create index if not exists trending_videos_game_idx on public.trending_videos (game, published_at desc);

-- One row: when the collector last finished, and whether one is running (older than 10 minutes counts as dead).
create table if not exists public.trending_sync (
  id integer primary key default 1 check (id = 1),
  last_run timestamptz not null default 'epoch',
  running_since timestamptz
);
insert into public.trending_sync (id) values (1) on conflict (id) do nothing;

alter table public.trending_videos enable row level security;
alter table public.trending_sync enable row level security;
revoke all on table public.trending_videos, public.trending_sync from public, anon, authenticated;
