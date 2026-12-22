-- Smashy's own online tournaments (round 1615).
-- 1. Sign-ups stay open until the bracket starts. They used to close at the listed start time, even when the
--    host hadn't started the bracket yet, so anyone a minute late was refused. An event left open and never
--    started still closes, 3 hours after its listed time.
-- 2. profile_credits() (20270125940000_contributor_credits.sql) also counts, for official Smashy events only:
--    champion: ones they won, with at least 4 entrants;
--    played:   finished ones where they played at least one real set (a no-show or a bye doesn't count).
-- Safe to run twice.

do $$
declare
  fn regprocedure;
  def text;
  old_check constant text := 'e.starts_at < now() then';
  new_check constant text := 'e.starts_at < now() - interval ''3 hours'' then';
begin
  foreach fn in array array[
    'public.join_hosted_event(uuid)'::regprocedure,
    'public.join_hosted_team(uuid, uuid, text)'::regprocedure,
    'public.join_hosted_waitlist(uuid)'::regprocedure
  ] loop
    def := pg_get_functiondef(fn);
    if position(new_check in def) > 0 then continue; end if;
    if position(old_check in def) = 0 then raise exception 'No start-time check found in %', fn; end if;
    execute replace(def, old_check, new_check);
  end loop;
end;
$$;

create or replace function public.profile_credits(p_user uuid) returns jsonb
  language sql stable security definer set search_path = ''
as $$
  select case
    when p_user is null or (auth.uid() is null and private.is_minor(p_user)) then '{}'::jsonb
    else jsonb_build_object(
      'champion', (
        select count(*)
        from public.hosted_entrants w
        join public.hosted_events e on e.id = w.event_id
        where w.user_id = p_user and w.placement = 1
          and e.official and e.status = 'completed' and e.removed_at is null and e.parent_id is null
          and (select count(*) from public.hosted_entrants n where n.event_id = e.id)
            + (select count(*) from public.hosted_guests g where g.event_id = e.id) >= 4
      ),
      'played', (
        select count(*)
        from public.hosted_entrants w
        join public.hosted_events e on e.id = w.event_id
        where w.user_id = p_user
          and e.official and e.status = 'completed' and e.removed_at is null and e.parent_id is null
          and exists (
            select 1 from public.hosted_sets s
            where s.event_id = e.id and p_user in (s.p1_id, s.p2_id)
              and s.winner is not null and s.p1_score >= 0 and s.p2_score >= 0
          )
      ),
      'invited', (
        select count(*)
        from public.invite_codes c
        join public.invite_redemptions r on r.code = c.code
        where c.created_by = p_user
          and r.user_id <> p_user
          and exists (select 1 from public.profiles p where p.id = r.user_id)
      ),
      'hosted', (
        select count(*)
        from public.hosted_events e
        where e.host_id = p_user and e.status = 'completed' and e.removed_at is null and e.parent_id is null
          and (select count(*) from public.hosted_entrants n where n.event_id = e.id)
            + (select count(*) from public.hosted_guests g where g.event_id = e.id) >= 4
      ),
      'vods', (
        (select count(*) from (select distinct v.source, v.set_id from public.set_vods v where v.added_by = p_user) s)
        + (select count(*) from public.major_vods m where m.suggested_by = p_user and m.status = 'approved')
      ),
      'helped', (
        (select count(*) from public.history_moments h where h.suggested_by = p_user and h.status = 'approved')
        + (select count(*) from public.major_suggestions s where s.user_id = p_user and s.status = 'approved')
        + (select count(*) from public.community_suggestions s where s.user_id = p_user and s.status = 'done')
        + (select count(*) from public.reel_submissions r where r.user_id = p_user and r.status = 'approved')
      )
    )
  end;
$$;
revoke all on function public.profile_credits(uuid) from public;
grant execute on function public.profile_credits(uuid) to anon, authenticated;
