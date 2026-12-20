-- Where each new account came from (round 1602): the site that linked the person to Smashy (like
-- "reddit.com"), a campaign word from the link if it had one, the first page they opened, and whether they
-- joined inside the iPhone or Android app. One row per account, written once, so Matthew can see which
-- places bring players in. Nothing about what a person does afterwards is kept here.
--   * Server-only: no player or guest can read or write the table.
--   * record_signup_source() writes the caller's own row, only while their account is under a day old,
--     and never a second time (the first answer stands). Everything is trimmed and length-capped.
--   * Deleting an account deletes its row.
-- Safe to run twice.

create table if not exists public.signup_sources (
  user_id uuid primary key references auth.users(id) on delete cascade,
  referrer text check (char_length(referrer) <= 100),
  utm_source text check (char_length(utm_source) <= 60),
  landing text check (char_length(landing) <= 120),
  app text check (app in ('ios', 'android')),
  created_at timestamptz not null default now()
);
alter table public.signup_sources enable row level security;
revoke all on table public.signup_sources from public, anon, authenticated;

create or replace function public.record_signup_source(p_referrer text, p_utm text, p_landing text, p_app text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_created timestamptz;
begin
  if v_user is null then return; end if;
  select u.created_at into v_created from auth.users u where u.id = v_user;
  if v_created is null or v_created < now() - interval '1 day' then return; end if;
  insert into public.signup_sources (user_id, referrer, utm_source, landing, app)
  values (
    v_user,
    nullif(left(lower(btrim(coalesce(p_referrer, ''))), 100), ''),
    nullif(left(lower(btrim(coalesce(p_utm, ''))), 60), ''),
    nullif(left(btrim(coalesce(p_landing, '')), 120), ''),
    case when p_app in ('ios', 'android') then p_app end
  )
  on conflict (user_id) do nothing;
end;
$$;
revoke all on function public.record_signup_source(text, text, text, text) from public, anon;
grant execute on function public.record_signup_source(text, text, text, text) to authenticated;
