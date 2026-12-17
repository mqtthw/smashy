-- Practice plan (round 1262, item 8 of docs/review-midlevel-melee-2026-12-09.md; Matthew 2026-12-09: saved "In the
-- account"): a member picks up to three things to work on in Melee, such as a lesson topic ("topic:ledge") or a
-- character to beat ("vs:jigglypuff"), and the Getting better page puts the matching lessons, trainers and matchup
-- pages together for them.
--
-- One row per member. Private: only its owner can see or change it. Nothing here changes or deletes existing rows;
-- safe to run again.

create table if not exists public.practice_plans (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  game text not null default 'melee' check (game = 'melee'),
  -- Up to three focuses, each "topic:<key>" or "vs:<character key>".
  focuses text[] not null default '{}' check (
    cardinality(focuses) = 0
    or array_to_string(focuses, ',') ~ '^(topic|vs):[a-z-]{1,40}(,(topic|vs):[a-z-]{1,40}){0,2}$'
  ),
  updated_at timestamptz not null default now()
);

alter table public.practice_plans enable row level security;
revoke all on public.practice_plans from anon;
grant select, insert, update, delete on public.practice_plans to authenticated;

drop policy if exists "Practice plan: see your own" on public.practice_plans;
create policy "Practice plan: see your own" on public.practice_plans for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "Practice plan: add your own" on public.practice_plans;
create policy "Practice plan: add your own" on public.practice_plans for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Practice plan: change your own" on public.practice_plans;
create policy "Practice plan: change your own" on public.practice_plans for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Practice plan: delete your own" on public.practice_plans;
create policy "Practice plan: delete your own" on public.practice_plans for delete to authenticated
  using (user_id = (select auth.uid()));
-- Not while suspended (as on every table members write to, round 768).
drop policy if exists "Not while suspended (add)" on public.practice_plans;
create policy "Not while suspended (add)" on public.practice_plans as restrictive for insert to authenticated
  with check (not (select private.is_suspended()));
drop policy if exists "Not while suspended (change)" on public.practice_plans;
create policy "Not while suspended (change)" on public.practice_plans as restrictive for update to authenticated
  using (not (select private.is_suspended())) with check (not (select private.is_suspended()));
