-- Arcade: signed-in daily scores (round 1372; the Arcade review's "signed-in streaks and leaderboards"). The daily
-- gauntlet's score lived only in the browser. A signed-in player's result for a day is now also kept here, so the
-- gauntlet can show the day's leaderboard and a streak that follows the player to another device.
--
-- One row per player per game per day, written once: no update, no delete (a profile's removal takes its rows).
-- The score is worked out in the player's browser, so it can be made up. What the database holds it to: your own
-- row only, a known game, a score within that game's total, and today's puzzle number (give or take one day for
-- time zones and clocks), so nobody can fill in past days or change a score after the fact.
--
-- Anyone may read (guests get read features): a leaderboard is public. Nothing here changes or deletes existing
-- rows; safe to run again.

create table if not exists public.arcade_scores (
  user_id uuid not null references public.profiles (id) on delete cascade,
  game text not null check (game in ('gauntlet')),
  day integer not null check (day > 0), -- the Arcade's puzzle number: 1 on 2026-11-26 (UTC), one more each day
  score smallint not null,
  total smallint not null,
  created_at timestamptz not null default now(),
  primary key (user_id, game, day),
  constraint arcade_scores_range check (score between 0 and total),
  constraint arcade_scores_total check (game <> 'gauntlet' or total = 5)
);
create index if not exists arcade_scores_board_idx on public.arcade_scores (game, day, score desc, created_at);

alter table public.arcade_scores enable row level security;
revoke all on public.arcade_scores from anon, authenticated;
grant select on public.arcade_scores to anon, authenticated;
grant insert on public.arcade_scores to authenticated;

drop policy if exists arcade_scores_read on public.arcade_scores;
create policy arcade_scores_read on public.arcade_scores for select to anon, authenticated using (true);

drop policy if exists arcade_scores_add on public.arcade_scores;
create policy arcade_scores_add on public.arcade_scores for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and abs(day - (floor(extract(epoch from (now() - timestamptz '2026-11-26 00:00:00+00')) / 86400)::integer + 1)) <= 1
  );
