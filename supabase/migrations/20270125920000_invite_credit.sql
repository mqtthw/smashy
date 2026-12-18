-- Invite credit: every player gets one personal invite link, and the profile shows how many players
-- joined through their links. Built on the private beta's invite codes (20261109199000_invites.sql):
-- a "personal" code is an invite code with no use limit, and credit is counted from the redemptions
-- that already record who joined with which code. Nothing is stored that a player can write, so
-- nobody can give themself credit:
--   * invite_codes and invite_redemptions stay server-only (no access for anon or authenticated);
--   * a redemption is only ever written by redeem_invite(), once per account (user_id is the key);
--   * redeem_invite() does nothing for an account that already has a profile (an existing player
--     can't be "invited"), or for a player's own code;
--   * the count only includes people who went on to set up a profile.
-- Safe to run twice.

alter table public.invite_codes add column if not exists personal boolean not null default false;

-- One personal code per player; and the two lookups the count needs.
create unique index if not exists invite_codes_personal_owner_key on public.invite_codes (created_by) where personal;
create index if not exists invite_codes_created_by_idx on public.invite_codes (created_by) where created_by is not null;
create index if not exists invite_redemptions_code_idx on public.invite_redemptions (code) where code is not null;

create or replace function public.redeem_invite(p_code text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); c record; k text := upper(btrim(coalesce(p_code, '')));
begin
  if me is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.invite_redemptions where user_id = me) then return; end if;
  -- A code is for someone new: an account that already has a profile can't use one (so existing
  -- players can't hand each other credit).
  if exists (select 1 from public.profiles where id = me) then return; end if;
  perform private.rate_limit('invite', 10, interval '1 hour');
  select * into c from public.invite_codes where code = k for update;
  -- Not valid: keep the logged attempt (no error = no rollback), as before.
  if not found or c.disabled or (c.expires_at is not null and c.expires_at < now()) then return; end if;
  if c.created_by is not distinct from me then return; end if;                 -- never your own code
  if c.personal and private.invite_only() then return; end if;                  -- personal links don't open the private beta
  if not c.personal and c.uses >= c.max_uses then return; end if;               -- personal links have no use limit
  update public.invite_codes set uses = uses + 1 where code = k;
  insert into public.invite_redemptions (user_id, code) values (me, k);
end;
$$;
revoke all on function public.redeem_invite(text) from public, anon;
grant execute on function public.redeem_invite(text) to authenticated;

-- What a profile has earned, as { "invited": n }. Counts only, never who. A teen's are hidden from
-- guests, like the rest of their profile. More kinds of credit get added to this one answer later.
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
      )
    )
  end;
$$;
revoke all on function public.profile_credits(uuid) from public;
grant execute on function public.profile_credits(uuid) to anon, authenticated;
