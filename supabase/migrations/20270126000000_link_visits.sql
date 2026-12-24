-- How many people open the links that lead to Smashy (round 1639): one number per day, per source (the word on
-- a shared link like ?ref=kill, or the site that linked here like "reddit.com") and per area of the site they
-- landed on ("/play", "/arcade/kill"). Signup_sources only counts accounts, so a post that brought 300 people
-- and no accounts looked the same as one nobody opened.
--   * Totals only: nothing about the visitor is sent or kept.
--   * Server-only to read. count_link_visit() is open to guests, so it is held to short plain words and 300
--     rows a day; past that, new sources aren't added that day. Anyone could still push a number up by hand,
--     so these are a guide, not an audit.
-- Safe to run twice.

create table if not exists public.link_visits (
  day date not null default (now() at time zone 'utc')::date,
  source text not null check (source ~ '^[a-z0-9._-]{1,100}$'),
  area text not null check (area ~ '^/[a-z0-9/-]{0,60}$'),
  visits integer not null default 1 check (visits > 0),
  primary key (day, source, area)
);
alter table public.link_visits enable row level security;
revoke all on table public.link_visits from public, anon, authenticated;

create or replace function public.count_link_visit(p_source text, p_area text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
begin
  if p_source is null or p_area is null
    or p_source !~ '^[a-z0-9._-]{1,100}$' or p_area !~ '^/[a-z0-9/-]{0,60}$' then return; end if;
  update public.link_visits v set visits = v.visits + 1
    where v.day = v_day and v.source = p_source and v.area = p_area and v.visits < 1000000;
  if found then return; end if;
  if (select count(*) from public.link_visits v where v.day = v_day) >= 300 then return; end if;
  insert into public.link_visits (day, source, area) values (v_day, p_source, p_area)
  on conflict (day, source, area) do update set visits = least(public.link_visits.visits + 1, 1000000);
end;
$$;
revoke all on function public.count_link_visit(text, text) from public;
grant execute on function public.count_link_visit(text, text) to anon, authenticated;
