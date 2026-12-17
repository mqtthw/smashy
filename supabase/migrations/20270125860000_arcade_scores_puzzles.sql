-- Arcade: daily scores for Guess the major and Guess the player too (round 1375; round 1372 added the table for the
-- daily gauntlet). Each of those puzzles has one per game series, so the game is named "major:melee",
-- "player:ultimate" and so on. Their score is the tries left when solved (solved first try: all of them; not solved:
-- 0), out of the puzzle's tries.
--
-- Only the two rules about which games and totals are allowed change; no rows change. Safe to run again.

alter table public.arcade_scores drop constraint if exists arcade_scores_game_check;
alter table public.arcade_scores add constraint arcade_scores_game_check
  check (game ~ '^(gauntlet|(major|player):[a-z0-9]{1,20})$');

alter table public.arcade_scores drop constraint if exists arcade_scores_total;
alter table public.arcade_scores add constraint arcade_scores_total
  check (case when game = 'gauntlet' then total = 5 when game like 'major:%' then total = 5 else total = 6 end);
