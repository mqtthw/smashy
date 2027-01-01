-- Results from every offline Melee singles event since 2024 (round 1700, docs/luckystats-parity-plan.md R1). Safe to run twice.
--
-- Facts from start.gg, filled slowly by the server from 2027-01-08 (lib/meleeFill.ts): the events, their finished sets, and
-- the Glicko-2 rating (lib/glicko2.ts) each player has from them, a week at a time. Kept small on purpose: about a million
-- sets, no names (startgg_players has those), no index nothing reads yet.
--
--   melee_events.state:       0 found, 1 its sets are saved, 2 skipped (no sets, or start.gg won't give them).
--   melee_events.page, per:   where to go on in an event too big for one run (start.gg's page number and page size).
--   melee_sets.c1, c2:        who each player used most in the set, when start.gg has it (Smashy's key, "captain-falcon").
--   melee_rating_months:      a rating at the end of each month someone played, once it's sure enough to show.
--   melee_fill:               one row: weeks found and weeks rated so far (weeks are counted as in lib/majorRatings.ts).
--
-- Only the server reads and writes these. The functions exist so that each step is one small request that either happens
-- whole or not at all: a week's ratings can't be half saved, or counted twice. Nothing here changes or deletes existing rows.

create table if not exists public.melee_events (
  event_id int primary key,
  slug text not null,
  tournament text not null,
  name text not null,
  start_at timestamptz not null,
  entrants int not null default 0,
  country text,
  region text,
  state smallint not null default 0 check (state in (0, 1, 2)),
  tries smallint not null default 0,
  page smallint,
  per smallint,
  sets int not null default 0
);
create index if not exists melee_events_todo_idx on public.melee_events (start_at) where state = 0;
create index if not exists melee_events_start_idx on public.melee_events (start_at);

create table if not exists public.melee_sets (
  set_id bigint primary key,
  event_id int not null references public.melee_events (event_id) on delete cascade,
  p1 int not null,
  p2 int not null,
  winner smallint not null check (winner in (1, 2)),
  s1 smallint,
  s2 smallint,
  c1 text,
  c2 text
);
create index if not exists melee_sets_event_idx on public.melee_sets (event_id);

create table if not exists public.melee_ratings (
  player_id int primary key,
  rating real not null,
  rd real not null,
  vol real not null,
  sets int not null,
  wins int not null,
  peak real,
  week smallint not null
);

create table if not exists public.melee_rating_months (
  player_id int not null,
  month date not null,
  rating real not null,
  rd real not null,
  primary key (player_id, month)
);

create table if not exists public.melee_fill (
  id smallint primary key default 1 check (id = 1),
  found_week smallint not null,
  rated_week smallint not null,
  busy_until timestamptz
);
-- Week 1252 starts on Monday 1 January 2024: the week before it is where both begin.
insert into public.melee_fill (id, found_week, rated_week) values (1, 1251, 1251) on conflict (id) do nothing;

alter table public.melee_events enable row level security;
alter table public.melee_sets enable row level security;
alter table public.melee_ratings enable row level security;
alter table public.melee_rating_months enable row level security;
alter table public.melee_fill enable row level security;
revoke all on public.melee_events, public.melee_sets, public.melee_ratings, public.melee_rating_months, public.melee_fill from anon, authenticated;
-- No policies on purpose: only the server touches these tables.

-- Takes the fill for a few minutes, so two servers never work on it at once. Null when another has it, and once the whole
-- database is over 420 MB: at 500 the free plan stops taking anything in, from members too.
create or replace function public.melee_fill_start(seconds int) returns jsonb
  language sql set search_path = ''
as $$
  update public.melee_fill set busy_until = now() + make_interval(secs => least(greatest(seconds, 1), 600))
  where id = 1 and (busy_until is null or busy_until < now()) and pg_catalog.pg_database_size(pg_catalog.current_database()) < 420000000
  returning jsonb_build_object('found', found_week, 'rated', rated_week)
$$;

-- The events of the week after the last one found: [{event_id, slug, tournament, name, start_at, entrants, country, region}].
create or replace function public.melee_found(week int, events jsonb) returns void
  language plpgsql set search_path = ''
as $$
begin
  update public.melee_fill set found_week = week where id = 1 and found_week = week - 1;
  if not found then raise exception 'week % is not the next one to find', week; end if;
  insert into public.melee_events (event_id, slug, tournament, name, start_at, entrants, country, region)
  select e.event_id, e.slug, e.tournament, e.name, e.start_at, e.entrants, e.country, e.region
  from jsonb_to_recordset(events) as e (event_id int, slug text, tournament text, name text, start_at timestamptz, entrants int, country text, region text)
  on conflict (event_id) do nothing;
end $$;

-- A few events' sets, and the tags of players Smashy hasn't seen. "failed": events start.gg wouldn't give, skipped after three
-- tries. "part": an event only partly read, {event_id, page, per}.
create or replace function public.melee_save(done int[], sets jsonb, players jsonb, failed int[], part jsonb) returns void
  language plpgsql set search_path = ''
as $$
begin
  insert into public.melee_sets (set_id, event_id, p1, p2, winner, s1, s2, c1, c2)
  select s.set_id, s.event_id, s.p1, s.p2, s.winner, s.s1, s.s2, s.c1, s.c2
  from jsonb_to_recordset(sets) as s (set_id bigint, event_id int, p1 int, p2 int, winner smallint, s1 smallint, s2 smallint, c1 text, c2 text)
  on conflict (set_id) do nothing;
  insert into public.startgg_players (player_id, tag, prefix)
  select p.player_id, p.tag, p.prefix from jsonb_to_recordset(players) as p (player_id bigint, tag text, prefix text)
  on conflict (player_id) do nothing;
  update public.melee_events e
  set sets = n.sets, state = case when n.sets > 0 then 1 else 2 end
  from (select d.id, (select count(*)::int from public.melee_sets s where s.event_id = d.id) as sets from unnest(done) as d (id)) n
  where e.event_id = n.id;
  update public.melee_events set tries = tries + 1, state = case when tries >= 2 then 2 else 0 end where event_id = any (failed) and state = 0;
  update public.melee_events set page = (part->>'page')::smallint, per = (part->>'per')::smallint where event_id = (part->>'event_id')::int and state = 0;
end $$;

-- What rating a week takes: its sets as [p1, p2, winner], and those players' ratings so far. Short rows: this is the most
-- the fill ever reads. Null while the week isn't the next one, or still has events to save.
create or replace function public.melee_week(week int) returns jsonb
  language sql stable set search_path = ''
as $$
  with span as (
    select timestamptz '2000-01-03 00:00:00+00' + make_interval(days => 7 * week) as from_at
    from public.melee_fill f where f.id = 1 and f.rated_week = week - 1 and f.found_week >= week
  ), ready as (
    select from_at from span where not exists (select 1 from public.melee_events e where e.state = 0 and e.start_at < span.from_at + interval '7 days')
  ), s as (
    select x.p1, x.p2, x.winner from ready
    join public.melee_events e on e.state = 1 and e.start_at >= ready.from_at and e.start_at < ready.from_at + interval '7 days'
    join public.melee_sets x on x.event_id = e.event_id
  )
  select jsonb_build_object(
    'sets', (select coalesce(jsonb_agg(jsonb_build_array(p1, p2, winner)), '[]') from s),
    'players', (select coalesce(jsonb_agg(jsonb_build_array(r.player_id, r.rating, r.rd, r.vol, r.sets, r.wins, r.peak, r.week)), '[]')
      from public.melee_ratings r where r.player_id in (select p1 from s union select p2 from s))
  ) from ready
$$;

-- A week's new ratings, [[player, rating, rd, vol, sets, wins, peak]], all at once; "sure": deviations under this are kept by month.
create or replace function public.melee_rated(week int, ratings jsonb, sure real) returns void
  language plpgsql set search_path = ''
as $$
declare m date := date_trunc('month', (timestamp '2000-01-03' + make_interval(days => 7 * week)))::date;
begin
  update public.melee_fill set rated_week = week where id = 1 and rated_week = week - 1;
  if not found then raise exception 'week % is not the next one to rate', week; end if;
  insert into public.melee_ratings (player_id, rating, rd, vol, sets, wins, peak, week)
  select (r->>0)::int, (r->>1)::real, (r->>2)::real, (r->>3)::real, (r->>4)::int, (r->>5)::int, (r->>6)::real, week from jsonb_array_elements(ratings) as x (r)
  on conflict (player_id) do update
    set rating = excluded.rating, rd = excluded.rd, vol = excluded.vol, sets = excluded.sets, wins = excluded.wins, peak = excluded.peak, week = excluded.week;
  insert into public.melee_rating_months (player_id, month, rating, rd)
  select (r->>0)::int, m, (r->>1)::real, (r->>2)::real from jsonb_array_elements(ratings) as x (r) where (r->>2)::real < sure
  on conflict (player_id, month) do update set rating = excluded.rating, rd = excluded.rd;
end $$;

do $$
declare f text;
begin
  foreach f in array array['melee_fill_start(int)', 'melee_found(int, jsonb)', 'melee_save(int[], jsonb, jsonb, int[], jsonb)', 'melee_week(int)', 'melee_rated(int, jsonb, real)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
