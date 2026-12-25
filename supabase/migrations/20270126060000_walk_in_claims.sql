-- Walk-ins can claim their result (round 1655).
--
-- A walk-in is a name the host typed, or brought in from start.gg: a hosted_guests row. Until now that
-- name could never become anyone's account, so a player who joined Smashy after the bracket had nothing
-- on their profile, and couldn't report their own sets on the night. Now:
--
--   1. A signed-in member asks for a walk-in entry of a singles event ("that's me"): one row in
--      hosted_claims.
--   2. The host or a co-TO says yes or no.
--   3. On yes, the walk-in entry BECOMES that member's entry: a hosted_entrants row with the same seed,
--      check-in, sign-up time and placement; every set that named the walk-in names the member; the
--      "paid" tick moves; the walk-in row is deleted. From then on it is an ordinary signed-up entry, so
--      profile results, seasons, "you're up" alerts and reporting from a phone need no other change.
--
-- The rules, enforced here so they can't be skipped:
--   - one request per member per event (asking for another name replaces it); 10 requests a day
--   - singles only; not for someone already in the bracket; not across a block with the host
--   - nobody reads or writes hosted_claims directly: members go through the functions below, and the
--     site reads it on the server after checking who is asking
--   - linking needs a request from that member (their consent) and someone who runs the event. It is
--     run by the site's server only, inside the bracket's own lock, so it can't cross a result being
--     saved at the same moment.
--
-- Nothing here changes or deletes existing rows. Safe to run twice.

create table if not exists public.hosted_claims (
  event_id uuid not null references public.hosted_events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  guest_id uuid not null references public.hosted_guests (id) on delete cascade, -- the walk-in they say they are
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index if not exists hosted_claims_guest_idx on public.hosted_claims (guest_id);
create index if not exists hosted_claims_user_idx on public.hosted_claims (user_id);

alter table public.hosted_claims enable row level security;
revoke all on public.hosted_claims from public, anon, authenticated;
-- No policies on purpose: only the server (after checking who's asking) and the functions below touch it.

-- Someone who gets into the event another way (signs up, is added by the host, comes off the waitlist)
-- has no use for their request any more: it goes, so the host isn't asked about a walk-in for a
-- player who is already in.
create or replace function private.drop_claim_on_entry() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.hosted_claims where event_id = new.event_id and user_id = new.user_id;
  return null;
end;
$$;
revoke all on function private.drop_claim_on_entry() from public, anon, authenticated;
drop trigger if exists hosted_entrants_drop_claim on public.hosted_entrants;
create trigger hosted_entrants_drop_claim after insert on public.hosted_entrants
  for each row execute function private.drop_claim_on_entry();

-- "That walk-in is me." Returns true when this is a new request, or one for a different name than before.
create or replace function public.claim_hosted_walk_in(ev uuid, guest uuid) returns boolean
  language plpgsql security definer set search_path = ''
as $$
declare
  e record;
  uid uuid := auth.uid();
  had uuid;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into e from public.hosted_events where id = ev;
  if not found or e.removed_at is not null or e.status = 'canceled' then
    raise exception 'That event isn''t available.' using errcode = 'P0001';
  end if;
  if e.team_size <> 1 then raise exception 'Teams can''t be claimed.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = uid) then
    raise exception 'Finish setting up your profile first.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.hosted_guests g where g.id = guest and g.event_id = ev)
    or exists (select 1 from public.hosted_team_members m where m.guest_id = guest) then
    raise exception 'That walk-in isn''t in this event.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.hosted_entrants en where en.event_id = ev and en.user_id = uid) then
    raise exception 'You''re already in this event.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.blocks b where (b.blocker_id = e.host_id and b.blocked_id = uid) or (b.blocker_id = uid and b.blocked_id = e.host_id)) then
    raise exception 'You can''t join this event.' using errcode = 'P0001';
  end if;
  select c.guest_id into had from public.hosted_claims c where c.event_id = ev and c.user_id = uid;
  if had = guest then return false; end if;
  perform private.rate_limit('claim_walk_in', 10, interval '1 day');
  insert into public.hosted_claims (event_id, user_id, guest_id) values (ev, uid, guest)
  on conflict (event_id, user_id) do update set guest_id = excluded.guest_id, created_at = now();
  return true;
end;
$$;

-- Take your own request back.
create or replace function public.cancel_hosted_claim(ev uuid) returns void
  language sql security definer set search_path = ''
as $$
  delete from public.hosted_claims where event_id = ev and user_id = auth.uid();
$$;

-- The host or a co-TO says no: the request goes. (A member who keeps asking can be blocked.)
create or replace function public.host_decline_claim(ev uuid, person uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not private.runs_event(ev, auth.uid()) then
    raise exception 'Only the host can do that.' using errcode = 'P0001';
  end if;
  delete from public.hosted_claims where event_id = ev and user_id = person;
end;
$$;

-- The host or a co-TO (`by_user`) says yes: the walk-in `person` asked for becomes their own entry.
-- `also`: other brackets of the same event (a Redemption bracket, say) where a walk-in has the same name;
-- those become theirs too. The caller holds the bracket lock of `ev` and of each bracket in `also`.
-- Returns the brackets that changed.
create or replace function public.host_link_walk_in(ev uuid, person uuid, by_user uuid, also uuid[] default '{}') returns uuid[]
  language plpgsql security definer set search_path = ''
as $$
declare
  e record;
  asked record;
  main uuid;
  b record;
  done uuid[] := '{}';
begin
  if by_user is null or not private.runs_event(ev, by_user) then
    raise exception 'Only the host can do that.' using errcode = 'P0001';
  end if;
  select * into e from public.hosted_events where id = ev;
  if not found or e.team_size <> 1 then raise exception 'That event isn''t available.' using errcode = 'P0001'; end if;
  select c.guest_id, g.tag into asked
    from public.hosted_claims c join public.hosted_guests g on g.id = c.guest_id
    where c.event_id = ev and c.user_id = person;
  if not found then raise exception 'That request is gone.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = person) then
    raise exception 'That player isn''t on Smashy.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.blocks k where (k.blocker_id = e.host_id and k.blocked_id = person) or (k.blocker_id = person and k.blocked_id = e.host_id)) then
    raise exception 'That player can''t join this event.' using errcode = 'P0001';
  end if;
  main := coalesce(e.parent_id, e.id);
  for b in
    select g.id as guest_id, g.event_id, g.seed, g.checked_in_at, g.placement, g.created_at
    from public.hosted_guests g
    join public.hosted_events x on x.id = g.event_id
    where x.team_size = 1
      and (g.id = asked.guest_id
        or (x.id = any (also) and (x.id = main or x.parent_id = main) and lower(btrim(g.tag)) = lower(btrim(asked.tag))))
      and not exists (select 1 from public.hosted_team_members m where m.guest_id = g.id)
    order by (g.id = asked.guest_id) -- the one they asked for last
    for update of g
  loop
    if exists (select 1 from public.hosted_entrants en where en.event_id = b.event_id and en.user_id = person) then
      if b.guest_id = asked.guest_id then
        raise exception 'They''re already in this bracket.' using errcode = 'P0001';
      end if;
      continue; -- already signed up in that other bracket: its walk-in stays as it is
    end if;
    insert into public.hosted_entrants (event_id, user_id, seed, checked_in_at, placement, created_at)
      values (b.event_id, person, b.seed, b.checked_in_at, b.placement, b.created_at);
    update public.hosted_sets set p1_id = person where event_id = b.event_id and p1_id = b.guest_id;
    update public.hosted_sets set p2_id = person where event_id = b.event_id and p2_id = b.guest_id;
    delete from public.hosted_paid where event_id = b.event_id and entry_id = person;
    update public.hosted_paid set entry_id = person where event_id = b.event_id and entry_id = b.guest_id;
    delete from public.hosted_waitlist where event_id = b.event_id and user_id = person;
    delete from public.hosted_guests where id = b.guest_id; -- every request for this walk-in goes with it
    done := done || b.event_id;
  end loop;
  if not (ev = any (done)) then
    raise exception 'That walk-in isn''t in this event any more.' using errcode = 'P0001';
  end if;
  delete from public.hosted_claims where user_id = person and event_id = any (done);
  return done;
end;
$$;

revoke all on function public.claim_hosted_walk_in(uuid, uuid), public.cancel_hosted_claim(uuid), public.host_decline_claim(uuid, uuid) from public, anon;
grant execute on function public.claim_hosted_walk_in(uuid, uuid), public.cancel_hosted_claim(uuid), public.host_decline_claim(uuid, uuid) to authenticated;
revoke all on function public.host_link_walk_in(uuid, uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.host_link_walk_in(uuid, uuid, uuid, uuid[]) to service_role;
