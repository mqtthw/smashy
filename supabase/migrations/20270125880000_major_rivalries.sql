-- Rivalries (round 1531, NEO!-inspired; Matthew: "Both"): the pairs of players who met most often at majors in one
-- game, counted from major_sets. Facts only: sets played, each side's wins, first and last meeting, how many majors.
-- Only sets where both players have a start.gg id (the hand-read pre-2015 sets have names only and are left out).
-- Each side's name is the one from their latest meeting. Reads a public table, so it runs as the caller.
-- Re-runnable.

create or replace function public.major_rivalries(p_game text, p_limit int default 60)
returns table (
  a_id text, a_name text, b_id text, b_name text,
  sets bigint, a_wins bigint, b_wins bigint, majors bigint,
  first_at timestamptz, last_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  with s as (
    select
      least(p1_id, p2_id) as a_id,
      greatest(p1_id, p2_id) as b_id,
      case when p1_id < p2_id then p1_name else p2_name end as a_name,
      case when p1_id < p2_id then p2_name else p1_name end as b_name,
      case when (winner = 1) = (p1_id < p2_id) then 1 else 0 end as a_won,
      major_slug,
      completed_at
    from public.major_sets
    where game = p_game and p1_id is not null and p2_id is not null and p1_id <> p2_id
  )
  select
    a_id,
    (array_agg(a_name order by completed_at desc nulls last))[1],
    b_id,
    (array_agg(b_name order by completed_at desc nulls last))[1],
    count(*),
    sum(a_won),
    count(*) - sum(a_won),
    count(distinct major_slug),
    min(completed_at),
    max(completed_at)
  from s
  group by a_id, b_id
  order by count(*) desc, max(completed_at) desc
  limit least(greatest(p_limit, 1), 200)
$$;

revoke all on function public.major_rivalries(text, int) from public;
grant execute on function public.major_rivalries(text, int) to anon, authenticated, service_role;
