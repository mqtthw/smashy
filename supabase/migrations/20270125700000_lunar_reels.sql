-- Lunar Melee's combos as real reels (round 1152, Matthew: "Lunar melee reels should be able to be liked, commented
-- on, and treated like a smashy post or like every other reel"). Until now they were mixed into Reels from a cached
-- list and never saved, so they had no likes, comments or page. Now the reels refresh saves each combo as a row in
-- public.reels (platform 'lunar', clip id 'lunar-<Lunar's clip id>', channel 'lunarmelee'), with what Smashy's player
-- needs to cut it from the replay in `lunar`. Likes (reel_likes), comments (posts.reel_clip_id), saving and the clip's
-- own page then work as for every other reel, and the ranking (reels_page) treats Lunar as one more platform.
--
-- Widens two checks, adds one nullable column and one channel row. Nothing is deleted. Safe to run again.

alter table public.reels drop constraint if exists reels_platform_check;
alter table public.reels add constraint reels_platform_check check (platform in ('twitch', 'youtube', 'lunar'));

alter table public.reel_channels drop constraint if exists reel_channels_platform_check;
alter table public.reel_channels add constraint reel_channels_platform_check check (platform in ('twitch', 'youtube', 'lunar'));
alter table public.reel_channels drop constraint if exists reel_channels_login_check;
alter table public.reel_channels add constraint reel_channels_login_check check (
  (platform = 'twitch' and login ~ '^[a-z0-9_]{2,25}$')
  or (platform = 'youtube' and login ~ '^UC[A-Za-z0-9_-]{22}$')
  or (platform = 'lunar' and login = 'lunarmelee')
);

-- The combo (lib/lunarCombos.ts LunarCombo): the replay, its first and last frames, the stage, both players, the damage.
alter table public.reels add column if not exists lunar jsonb
  check (lunar is null or (jsonb_typeof(lunar) = 'object' and pg_column_size(lunar) < 4000));
alter table public.reels drop constraint if exists reels_lunar_matches;
alter table public.reels add constraint reels_lunar_matches check ((platform = 'lunar') = (lunar is not null));

insert into public.reel_channels (login, platform, display_name, source, approved, blocked, default_game)
values ('lunarmelee', 'lunar', 'Lunar Melee', 'admin', true, false, 'melee')
on conflict (login) do nothing;

-- The ranking (as in 20261226100000_reels_fresher.sql) with Lunar as a platform of its own: its combos have no view
-- counts, so they take every fourth platform turn (as they came before, one after every few clips), and liked ones
-- climb like any reel through `proven`.
create or replace function public.reels_page(p_games text[], p_limit integer default 15, p_offset integer default 0, p_seen text[] default '{}'::text[])
returns setof public.reels
language sql
stable
set search_path to ''
as $function$
  with typical as (
    select platform, greatest(percentile_cont(0.5) within group (order by view_count), 1)::float8 as views
    from public.reels
    where game = any (p_games) and not low_quality and coalesce(submitted_at, created_at) > now() - interval '30 days'
    group by platform
  ),
  scored as (
    select r.clip_id,
      (r.clip_id = any (coalesce(p_seen, '{}'))) as seen,
      r.platform,
      (sqrt(r.view_count / t.views) + r.like_count * 0.5 + 0.2)
        / power(extract(epoch from (now() - coalesce(r.submitted_at, r.created_at))) / 86400.0 + 1, 1.5) as fresh,
      (r.view_count / t.views + r.like_count * 0.5) as proven
    from public.reels r
    join typical t on t.platform = r.platform
    where r.game = any (p_games)
      and not r.low_quality
      and coalesce(r.submitted_at, r.created_at) > now() - interval '30 days'
  ),
  placed as (
    select s.clip_id, s.seen, s.fresh,
      least(
        row_number() over (partition by s.seen, s.platform order by s.fresh desc, s.clip_id)
          * case s.platform when 'youtube' then 2.0 when 'lunar' then 4.0 else 1.0 end,
        row_number() over (partition by s.seen order by s.proven desc, s.clip_id) * 4.0 - 0.5
      ) as slot
    from scored s
  )
  select (p.*)::public.reels
  from placed o
  join public.reels p on p.clip_id = o.clip_id
  order by o.seen, o.slot, o.fresh desc, o.clip_id
  limit greatest(1, least(p_limit, 50))
  offset greatest(0, p_offset)
$function$;
