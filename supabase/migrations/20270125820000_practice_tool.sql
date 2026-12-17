-- Practice tool (docs/practice-tool-plan.md, Matthew 2026-12-09): free-form goals, routines of timed blocks, a
-- practice log, and a daily reminder at the member's own time.
--
-- Additive and safe to run again: new columns on practice_plans (round 1262), a new private table for logged
-- sessions, one more notification type, and a scheduled job. Nothing existing is changed or deleted.

-- 1. The plan: goals, routines and a scratch note as one document the app cleans on every save, plus reminders.
alter table public.practice_plans add column if not exists doc jsonb not null default '{}'::jsonb;
alter table public.practice_plans add column if not exists remind_days smallint not null default 0;
alter table public.practice_plans add column if not exists remind_at time not null default '18:00';
alter table public.practice_plans add column if not exists timezone text not null default 'UTC';
alter table public.practice_plans add column if not exists reminded_on date;

alter table public.practice_plans drop constraint if exists practice_plans_doc_check;
alter table public.practice_plans add constraint practice_plans_doc_check
  check (jsonb_typeof(doc) = 'object' and octet_length(doc::text) <= 60000);
alter table public.practice_plans drop constraint if exists practice_plans_remind_days_check;
-- One bit per weekday, Sunday = 1 … Saturday = 64; 0 is off.
alter table public.practice_plans add constraint practice_plans_remind_days_check check (remind_days between 0 and 127);
alter table public.practice_plans drop constraint if exists practice_plans_timezone_check;
alter table public.practice_plans add constraint practice_plans_timezone_check check (timezone ~ '^[A-Za-z0-9_+/-]{1,64}$');

-- 2. Logged practice sessions: private to their owner.
create table if not exists public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  started_at timestamptz not null,
  minutes smallint not null check (minutes between 0 and 720),
  routine text check (char_length(routine) <= 80),
  -- [{ "title": text, "minutes": number, "hits": int, "misses": int }], cleaned by the app.
  blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(blocks) = 'array' and octet_length(blocks::text) <= 8000),
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists practice_sessions_user_started on public.practice_sessions (user_id, started_at desc);

alter table public.practice_sessions enable row level security;
revoke all on public.practice_sessions from anon;
grant select, insert, update, delete on public.practice_sessions to authenticated;

drop policy if exists "Practice log: see your own" on public.practice_sessions;
create policy "Practice log: see your own" on public.practice_sessions for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Practice log: add your own" on public.practice_sessions;
create policy "Practice log: add your own" on public.practice_sessions for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Practice log: change your own" on public.practice_sessions;
create policy "Practice log: change your own" on public.practice_sessions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Practice log: delete your own" on public.practice_sessions;
create policy "Practice log: delete your own" on public.practice_sessions for delete to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Not while suspended (add)" on public.practice_sessions;
create policy "Not while suspended (add)" on public.practice_sessions as restrictive for insert to authenticated
  with check (not (select private.is_suspended()));
drop policy if exists "Not while suspended (change)" on public.practice_sessions;
create policy "Not while suspended (change)" on public.practice_sessions as restrictive for update to authenticated
  using (not (select private.is_suspended())) with check (not (select private.is_suspended()));

-- 3. The reminder alert type (the list as it is live on 2026-12-09, plus practice_reminder), and its push.
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'follow', 'follow_request', 'follow_accepted', 'like', 'reply', 'repost', 'quote', 'vote',
  'scene_approved', 'scene_rejected', 'admin_approved', 'admin_rejected', 'major_live', 'reaction',
  'clip_approved', 'clip_rejected', 'mention', 'message_request', 'event_reminder', 'weekly_digest', 'set_ready', 'event_result',
  'event_update', 'ladder_match', 'play_ping', 'play_request', 'play_accepted', 'play_ping_main', 'practice_reminder'
));

create or replace function private.push_notification() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if new.type in ('reply', 'mention', 'quote', 'follow', 'follow_request', 'follow_accepted', 'message_request', 'major_live', 'event_reminder', 'set_ready', 'event_result', 'event_update', 'ladder_match', 'play_ping', 'play_request', 'play_accepted', 'play_ping_main', 'practice_reminder') then
    perform private.request_push('notification', new.id);
  end if;
  return null;
end;
$$;

-- 4. Every 15 minutes: members whose reminder time has come today, in their own time zone, on a day they picked,
-- get one alert a day, unless they've already logged practice today. event_name carries what to work on (the
-- first goal's cue, written by the app into doc.remind), event_href opens the practice page.
create or replace function private.notify_practice_reminders() returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  with due as (
    select p.user_id, (now() at time zone p.timezone)::date as today,
           nullif(left(coalesce(p.doc ->> 'remind', ''), 120), '') as what
    from public.practice_plans p
    join pg_catalog.pg_timezone_names tz on tz.name = p.timezone
    where p.remind_days > 0
      and (p.remind_days & (1 << extract(dow from now() at time zone p.timezone)::int)) <> 0
      and (now() at time zone p.timezone)::time >= p.remind_at
      -- Not hours late: a reminder that couldn't go out near its time waits for the next day.
      and (now() at time zone p.timezone)::time - p.remind_at < interval '3 hours'
      and p.reminded_on is distinct from (now() at time zone p.timezone)::date
      and not exists (
        select 1 from public.practice_sessions s
        where s.user_id = p.user_id and (s.started_at at time zone p.timezone)::date = (now() at time zone p.timezone)::date
      )
  ), marked as (
    update public.practice_plans p set reminded_on = d.today
    from due d where p.user_id = d.user_id
    returning p.user_id
  )
  insert into public.notifications (user_id, actor_id, type, event_name, event_href)
  select d.user_id, null, 'practice_reminder', d.what, '/practice'
  from due d join marked m on m.user_id = d.user_id;
end;
$$;
revoke all on function private.notify_practice_reminders() from public, anon, authenticated;

select cron.unschedule('notify-practice-reminders') where exists (select 1 from cron.job where jobname = 'notify-practice-reminders');
select cron.schedule('notify-practice-reminders', '*/15 * * * *', $$select private.notify_practice_reminders()$$);
