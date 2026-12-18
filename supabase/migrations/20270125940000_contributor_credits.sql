-- Contributor credit: profile_credits() (20270125920000_invite_credit.sql) also counts what a player has
-- added to Smashy, from rows the database already keeps. No new tracking and nothing a player can write
-- directly: every count is of work the site's own checks or an admin's review let through.
--   hosted: brackets they ran on Smashy that finished, with at least 4 entrants (a test bracket doesn't count);
--   vods:   sets they added a video to (one per set, however many links), plus their approved major VODs;
--   helped: their suggestions an admin approved (history moments, major fixes, community suggestions, clips).
-- Posts and comments are left out on purpose: counting them would reward volume, not quality.
-- Safe to run twice.

create or replace function public.profile_credits(p_user uuid) returns jsonb
  language sql stable security definer set search_path = ''
as $$
  select case
    when p_user is null or (auth.uid() is null and private.is_minor(p_user)) then '{}'::jsonb
    else jsonb_build_object(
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
