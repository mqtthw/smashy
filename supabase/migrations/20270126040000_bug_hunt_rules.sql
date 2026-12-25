-- Five small rule fixes from the 2026-12-23 bug hunt (docs/code-review-2026-12-23.md; Matthew said yes on
-- 2026-12-24). The site already does its part for the first and the last; this makes the database refuse too,
-- for someone who skips the site and talks to the database directly.
--
--   1. A teen who deleted a direct chat still counts as being in it, so nobody can send them photos or
--      contact info there (privacy-1).
--   2. "Check-in is open" and "Starts in 1 hour" also go to doubles players (host-1).
--   3. The names on a doubles team with a teen need a finished Smashy profile to see, not just a login
--      (privacy-4, dbperm-5), like teen profiles and posts since round 695.
--   4. The "play requests" notification switch can be saved (dbperm-3).
--   5. A clip's title can't carry contact info when its owner is under 18 (dbperm-4), like their posts.
--
-- Only rules and functions change: no table, no column, and no existing row is touched. Safe to run again.

-- ---------- 1. Chats with a teen ----------

-- Is anyone in this chat under 18? A direct chat is always the same two people: "Delete chat" only marks
-- one of them as left, and the next message brings them back to read it, so both count whatever their
-- status. In a group, someone who left really is gone.
create or replace function private.conversation_has_teen(conv uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.conversation_members m
    join public.conversations c on c.id = m.conversation_id
    where m.conversation_id = conv
      and (m.status in ('active', 'request') or c.kind = 'direct')
      and private.is_minor(m.user_id)
  );
$$;
revoke all on function private.conversation_has_teen(uuid) from public;
grant execute on function private.conversation_has_teen(uuid) to authenticated;

-- ---------- 2. Check-in reminders for doubles ----------

-- As before for singles. A doubles team is one hosted_guests row (checked in as a team) with its players in
-- hosted_team_members: each player with an account gets the alert, until the team is checked in.
create or replace function private.notify_hosted_checkins() returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  -- Check-in is open.
  insert into public.notifications (user_id, actor_id, type, event_name, event_href)
  select who.user_id, null, 'event_update', left('Check-in is open: ' || e.name || '. Tap to check in', 200), '/host/' || e.id
  from public.hosted_events e
  cross join lateral (
    select en.user_id from public.hosted_entrants en
    where en.event_id = e.id and en.checked_in_at is null
    union
    select m.user_id from public.hosted_team_members m
    join public.hosted_guests g on g.id = m.guest_id
    where m.event_id = e.id and m.user_id is not null and g.checked_in_at is null
  ) who
  where e.removed_at is null
    and e.status in ('open', 'closed')
    and e.checkin_minutes > 0
    and now() >= e.starts_at - make_interval(mins => e.checkin_minutes)
    and now() < e.starts_at + interval '2 hours'
    and not exists (
      select 1 from public.notifications n
      where n.user_id = who.user_id and n.type = 'event_update' and n.event_href = '/host/' || e.id
        and n.event_name like 'Check-in is open:%'
    );

  -- No check-in: starts in about an hour. Not for an extra bracket when the player is also in the main
  -- event, on their own or on a team (they get the main event's reminder; one is enough).
  insert into public.notifications (user_id, actor_id, type, event_name, event_href)
  select who.user_id, null, 'event_update', left('Starts in 1 hour: ' || e.name, 200), '/host/' || e.id
  from public.hosted_events e
  cross join lateral (
    select en.user_id from public.hosted_entrants en where en.event_id = e.id
    union
    select m.user_id from public.hosted_team_members m where m.event_id = e.id and m.user_id is not null
  ) who
  where e.removed_at is null
    and e.status in ('open', 'closed')
    and e.checkin_minutes = 0
    and now() >= e.starts_at - interval '60 minutes'
    and now() < e.starts_at
    and (e.parent_id is null or not (
      exists (select 1 from public.hosted_entrants main where main.event_id = e.parent_id and main.user_id = who.user_id)
      or exists (select 1 from public.hosted_team_members main where main.event_id = e.parent_id and main.user_id = who.user_id)
    ))
    and not exists (
      select 1 from public.notifications n
      where n.user_id = who.user_id and n.type = 'event_update' and n.event_href = '/host/' || e.id
        and n.event_name like 'Starts in 1 hour:%'
    );
end;
$$;
revoke all on function private.notify_hosted_checkins() from public, anon, authenticated;

-- ---------- 3. Doubles teams with a teen ----------

drop policy if exists "Guests are public; teams with a teen need sign-in" on public.hosted_guests;
drop policy if exists "Guests are public; teams with a teen need a profile" on public.hosted_guests;
create policy "Guests are public; teams with a teen need a profile" on public.hosted_guests for select
  using (not members_only or (select private.viewer_has_profile()));

drop policy if exists "Team members are public; teams with a teen need sign-in" on public.hosted_team_members;
drop policy if exists "Team members are public; teams with a teen need a profile" on public.hosted_team_members;
create policy "Team members are public; teams with a teen need a profile" on public.hosted_team_members for select
  using ((select private.viewer_has_profile()) or not private.team_needs_sign_in(guest_id));

-- ---------- 4. Switching off play requests ----------

alter table public.profiles drop constraint if exists profiles_notification_mutes_check;
alter table public.profiles add constraint profiles_notification_mutes_check
  check (notification_mutes <@ array['like', 'reaction', 'repost', 'quote', 'follow', 'mention', 'reply', 'vote', 'event_reminder', 'weekly_digest', 'play_request']::text[]);

-- ---------- 5. Clip titles ----------

-- The same filter as posts and chat. The hint lets the site show its own message.
create or replace function private.check_teen_clip_title() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if private.has_contact_info(new.title) and private.is_minor(new.user_id) then
    raise exception 'Sharing or asking for contact info isn''t allowed here.' using errcode = 'P0001', hint = 'clip_contact';
  end if;
  return new;
end;
$$;
revoke all on function private.check_teen_clip_title() from public;
drop trigger if exists replay_clips_teen_contact on public.replay_clips;
create trigger replay_clips_teen_contact before insert or update of title on public.replay_clips
  for each row execute function private.check_teen_clip_title();
