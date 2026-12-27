-- The Play tab's overhaul (round 1668, Matthew: "Overhaul the Play tab"). Safe to run twice.
--
-- 1. "I want to play" is seen by every member, not only friends (members who joined since December follow nobody, so
--    pressing it showed them to no one), and alerts the members who asked to be told, plus anyone else looking.
-- 2. Game times: "Ultimate, Thursday 8pm". Others join; everyone in gets an alert before it starts and each
--    other's netplay codes. No free text anywhere in it, so there's nothing to moderate.
-- 3. What a guest sees: times, levels and counts. Never who.
--
-- The tables take no direct reads or writes: everything goes through the functions below. Same rules as asking
-- someone to play (round 722): a birthday on file, no blocks. Alerts to strangers keep the age bands apart, as before.

create table if not exists public.play_times (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  game text not null check (private.is_play_game(game)),
  skill text not null default 'any' check (skill in ('any', 'beginner', 'intermediate', 'advanced')),
  starts_at timestamptz not null,
  created_at timestamptz not null default now(),
  canceled_at timestamptz,
  reminded_at timestamptz
);
create index if not exists play_times_open_idx on public.play_times (starts_at) where canceled_at is null;
create index if not exists play_times_host_idx on public.play_times (host_id);

-- Everyone who's in, the host too.
create table if not exists public.play_time_players (
  time_id uuid not null references public.play_times (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (time_id, user_id)
);
create index if not exists play_time_players_user_idx on public.play_time_players (user_id);

alter table public.play_times enable row level security;
alter table public.play_time_players enable row level security;
revoke all on public.play_times, public.play_time_players from anon, authenticated;

-- ---------- Alert types (the list as it is live on 2026-12-27, plus the four play_time ones) ----------
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'follow', 'follow_request', 'follow_accepted', 'like', 'reply', 'repost', 'quote', 'vote',
  'scene_approved', 'scene_rejected', 'admin_approved', 'admin_rejected', 'major_live', 'reaction',
  'clip_approved', 'clip_rejected', 'mention', 'message_request', 'event_reminder', 'weekly_digest', 'set_ready', 'event_result',
  'event_update', 'ladder_match', 'play_ping', 'play_request', 'play_accepted', 'play_ping_main', 'practice_reminder',
  'play_time_new', 'play_time_join', 'play_time_soon', 'play_time_off'
));

create or replace function private.push_notification() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if new.type in ('reply', 'mention', 'quote', 'follow', 'follow_request', 'follow_accepted', 'message_request', 'major_live', 'event_reminder', 'set_ready', 'event_result', 'event_update', 'ladder_match', 'play_ping', 'play_request', 'play_accepted', 'play_ping_main', 'practice_reminder', 'play_time_new', 'play_time_join', 'play_time_soon', 'play_time_off') then
    perform private.request_push('notification', new.id);
  end if;
  return null;
end;
$$;

-- ---------- Alerts to members who want games ----------
-- Same limits as @matchmaking: one per sender per 30 minutes, at most one per person per 10 minutes, no blocks,
-- same age band, 300 people.
create or replace function private.play_alert(p_from uuid, p_game text, p_type text, p_href text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare band text;
begin
  insert into public.play_settings (user_id, last_ping_at) values (p_from, now())
    on conflict (user_id) do update set last_ping_at = now()
    where play_settings.last_ping_at is null or play_settings.last_ping_at < now() - interval '30 minutes';
  if not found then return; end if;
  band := private.age_band(p_from);
  insert into public.notifications (user_id, actor_id, type, event_name, event_href)
    select s.user_id, p_from, p_type, p_game, p_href
    from public.play_settings s
    where (p_game = any (s.ping_games) or (s.looking_game = p_game and s.looking_until > now()))
      and s.user_id <> p_from
      and not private.is_blocked(s.user_id, p_from)
      and private.age_band(s.user_id) = band
      and not exists (select 1 from public.notifications n
                      where n.user_id = s.user_id and n.type in ('play_ping', 'play_ping_main', 'play_time_new') and n.created_at > now() - interval '10 minutes')
    limit 300;
end;
$$;
revoke all on function private.play_alert(uuid, text, text, text) from public, anon, authenticated;

-- Turning "I want to play" on (or to another game) tells them. Changing how long doesn't.
create or replace function private.after_looking() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if new.looking_until is null or new.looking_until <= now() then return null; end if;
  if tg_op = 'UPDATE' and old.looking_until > now() and old.looking_game is not distinct from new.looking_game then return null; end if;
  perform private.play_alert(new.user_id, new.looking_game, 'play_ping', '/play?room=' || new.looking_game);
  return null;
end;
$$;
revoke all on function private.after_looking() from public, anon, authenticated;
drop trigger if exists play_settings_after_looking on public.play_settings;
create trigger play_settings_after_looking after insert or update of looking_until, looking_game on public.play_settings
  for each row execute function private.after_looking();

-- ---------- Game times ----------
create or replace function public.plan_play_time(p_game text, p_starts_at timestamptz, p_skill text default 'any') returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  tid uuid;
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid) then raise exception 'Finish joining first.' using errcode = '42501'; end if;
  if not private.has_birthday(uid) then raise exception 'Add your birthday on your profile to set a time.' using errcode = 'P0403'; end if;
  if p_game is null or not private.is_play_game(p_game) then raise exception 'Pick a game.' using errcode = '22023'; end if;
  if p_skill is null or p_skill not in ('any', 'beginner', 'intermediate', 'advanced') then raise exception 'Pick a level.' using errcode = '22023'; end if;
  if p_starts_at is null or p_starts_at < now() or p_starts_at > now() + interval '14 days' then
    raise exception 'Pick a time in the next two weeks.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('play_time:' || uid::text, 0)); -- two taps at once: the second one waits, then counts the first
  if (select count(*) from public.play_times where host_id = uid and canceled_at is null and starts_at > now()) >= 3 then
    raise exception 'You already have 3 times set.' using errcode = 'P0409';
  end if;
  if (select count(*) from public.play_times where host_id = uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many today. Try again tomorrow.' using errcode = 'P0429';
  end if;
  insert into public.play_times (host_id, game, skill, starts_at) values (uid, p_game, p_skill, p_starts_at) returning id into tid;
  insert into public.play_time_players (time_id, user_id) values (tid, uid);
  perform private.play_alert(uid, p_game, 'play_time_new', '/play?room=' || p_game || '#times');
  return tid;
end;
$$;

create or replace function public.join_play_time(p_id uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  pt public.play_times;
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid) then raise exception 'Finish joining first.' using errcode = '42501'; end if;
  if not private.has_birthday(uid) then raise exception 'Add your birthday on your profile to join.' using errcode = 'P0403'; end if;
  select * into pt from public.play_times where id = p_id for update;
  if pt.id is null or pt.canceled_at is not null or pt.starts_at < now() - interval '2 hours' then
    raise exception 'That one is over.' using errcode = 'P0002';
  end if;
  -- Being in shares your code with everyone in it, so not with someone on either side of a block.
  if exists (select 1 from public.play_time_players x where x.time_id = p_id and x.user_id <> uid and private.is_blocked(uid, x.user_id)) then
    raise exception 'That one is over.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.play_time_players where time_id = p_id and user_id = uid) then return; end if;
  if (select count(*) from public.play_time_players where time_id = p_id) >= 8 then raise exception 'It''s full.' using errcode = 'P0409'; end if;
  insert into public.play_time_players (time_id, user_id) values (p_id, uid);
  -- The host hears once, however often someone leaves and comes back.
  if not exists (select 1 from public.notifications n
                 where n.user_id = pt.host_id and n.actor_id = uid and n.type = 'play_time_join' and n.created_at > now() - interval '6 hours') then
    insert into public.notifications (user_id, actor_id, type, event_name, event_href)
      values (pt.host_id, uid, 'play_time_join', pt.game, '/play?room=' || pt.game || '#times');
  end if;
end;
$$;

-- Leave; the host leaving calls it off, and the others hear.
create or replace function public.leave_play_time(p_id uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  pt public.play_times;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  select * into pt from public.play_times where id = p_id for update;
  if pt.id is null or pt.canceled_at is not null then return; end if;
  if pt.host_id <> uid then
    delete from public.play_time_players where time_id = p_id and user_id = uid;
    return;
  end if;
  update public.play_times set canceled_at = now() where id = p_id;
  if pt.starts_at > now() then
    insert into public.notifications (user_id, actor_id, type, event_name, event_href)
      select x.user_id, uid, 'play_time_off', pt.game, '/play?room=' || pt.game || '#times'
      from public.play_time_players x where x.time_id = p_id and x.user_id <> uid and not private.is_blocked(uid, x.user_id);
  end if;
end;
$$;

-- What a member sees: who wants to play now, and the times (up to 2 hours after they start). One answer, so the page
-- asks the database once. Codes only for a time you're in, from 30 minutes before it. A Slippi code stays yours;
-- an arena or room is made fresh each time, so an old one isn't shown.
create or replace function public.play_board(p_game text default null) returns jsonb
  language sql stable security definer set search_path = ''
as $$
  with me as (select (select auth.uid()) as id where (select private.viewer_has_profile()))
  select jsonb_build_object(
    'looking', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'tag', q.tag, 'handle', q.handle, 'avatar', q.avatar_path, 'region', q.region, 'game', q.looking_game, 'until', q.looking_until) order by q.looking_until desc)
      from (
        select p.id, p.tag, p.handle, p.avatar_path, p.region, s.looking_game, s.looking_until
        from me, public.play_settings s join public.profiles p on p.id = s.user_id
        where s.looking_until > now() and (p_game is null or s.looking_game = p_game)
          and s.user_id <> me.id and not private.is_blocked(me.id, s.user_id)
        order by s.looking_until desc limit 30
      ) q), '[]'::jsonb),
    'times', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'game', q.game, 'skill', q.skill, 'at', q.starts_at, 'host', q.host_id, 'region', q.region, 'in', q.is_in, 'people', q.people) order by q.starts_at)
      from (
        select t.id, t.game, t.skill, t.starts_at, t.host_id, h.region, mine.is_in,
          (select jsonb_agg(jsonb_build_object('id', p.id, 'tag', p.tag, 'handle', p.handle, 'avatar', p.avatar_path,
              'code', case when mine.is_in and t.starts_at <= now() + interval '30 minutes' then (
                select c.code from public.play_codes c
                where c.user_id = p.id and c.game = t.game and (t.game = 'melee' or c.updated_at > t.starts_at - interval '3 hours')) end
            ) order by p.id <> t.host_id, x.joined_at)
           from public.play_time_players x join public.profiles p on p.id = x.user_id
           where x.time_id = t.id and not private.is_blocked(me.id, x.user_id)) as people
        from me, public.play_times t
        join public.profiles h on h.id = t.host_id
        cross join lateral (select exists (select 1 from public.play_time_players y where y.time_id = t.id and y.user_id = me.id) as is_in) mine
        where t.canceled_at is null and t.starts_at > now() - interval '2 hours' and (p_game is null or t.game = p_game)
          and not private.is_blocked(me.id, t.host_id)
        order by t.starts_at limit 30
      ) q), '[]'::jsonb)
  );
$$;

-- What anyone sees: counts and times, never who.
create or replace function public.play_board_public(p_game text default null) returns jsonb
  language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'looking', (select count(*) from public.play_settings s where s.looking_until > now() and (p_game is null or s.looking_game = p_game)),
    'times', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'game', q.game, 'skill', q.skill, 'at', q.starts_at, 'players', q.players) order by q.starts_at)
      from (
        select t.id, t.game, t.skill, t.starts_at, (select count(*) from public.play_time_players x where x.time_id = t.id) as players
        from public.play_times t
        where t.canceled_at is null and t.starts_at > now() - interval '30 minutes' and (p_game is null or t.game = p_game)
        order by t.starts_at limit 10
      ) q), '[]'::jsonb)
  );
$$;

revoke all on function public.plan_play_time(text, timestamptz, text), public.join_play_time(uuid), public.leave_play_time(uuid),
  public.play_board(text), public.play_board_public(text) from public, anon;
grant execute on function public.plan_play_time(text, timestamptz, text), public.join_play_time(uuid), public.leave_play_time(uuid),
  public.play_board(text) to authenticated;
grant execute on function public.play_board_public(text) to anon, authenticated;

-- ---------- Every 5 minutes: "it starts soon" to everyone in (once somebody has joined), and old ones go ----------
create or replace function private.notify_play_times() returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  with due as (
    update public.play_times t set reminded_at = now()
    where t.reminded_at is null and t.canceled_at is null
      and t.starts_at between now() - interval '10 minutes' and now() + interval '15 minutes'
      and (select count(*) from public.play_time_players x where x.time_id = t.id) >= 2
    returning t.id, t.game
  )
  insert into public.notifications (user_id, actor_id, type, event_name, event_href)
    select x.user_id, null, 'play_time_soon', d.game, '/play?room=' || d.game || '#times'
    from due d join public.play_time_players x on x.time_id = d.id;
  delete from public.play_times where starts_at < now() - interval '7 days';
end;
$$;
revoke all on function private.notify_play_times() from public, anon, authenticated;

select cron.unschedule('notify-play-times') where exists (select 1 from cron.job where jobname = 'notify-play-times');
select cron.schedule('notify-play-times', '*/5 * * * *', $$select private.notify_play_times()$$);
