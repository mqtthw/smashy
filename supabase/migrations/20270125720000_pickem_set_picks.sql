-- Pick'em, set by set (docs/pickem-sets-plan.md, Matthew 2026-12-02: "Yes, build it"): during a major, members pick
-- the winner of each set of the final bracket (top 64 to the end) before it starts. A set locks when start.gg says it
-- has started; points come from start.gg's result (1 a set in top 64 to top 16, 2 in top 8, 3 in grand finals),
-- added to the champion and top 8 sheet in pickem_picks.
--
-- One row per member per set. `pick` is the start.gg entrant id of the player picked; `tag` their tag then (so the
-- page shows names without asking start.gg again); `worth` the set's points, fixed when picked from its round.
--
-- Nobody reads or writes this table directly: the site saves picks on the server (checking the set hasn't started)
-- and shows other members' picks only once a set has locked.
--
-- Nothing here changes or deletes existing rows; safe to run again.

create table if not exists public.pickem_set_picks (
  event_id bigint not null check (event_id > 0), -- start.gg event id
  set_id bigint not null check (set_id > 0), -- start.gg set id
  user_id uuid not null references public.profiles (id) on delete cascade,
  pick text not null check (pick ~ '^\d{1,12}$'), -- start.gg entrant id
  tag text not null check (char_length(tag) between 1 and 80),
  round text not null check (char_length(round) <= 80),
  worth smallint not null check (worth between 1 and 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (set_id, user_id)
);
create index if not exists pickem_set_picks_event_idx on public.pickem_set_picks (event_id, user_id);

alter table public.pickem_set_picks enable row level security;
revoke all on public.pickem_set_picks from anon, authenticated;
-- No policies on purpose: only the server touches this table.
