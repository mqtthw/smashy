-- Who players use, from the results of every offline Melee event (round 1701, lib/meleeMains.ts). Safe to run twice.
--
-- [[player, character, sets], ...] for these players' sets of the last two years that start.gg has characters for. Asked about
-- once a day, for the rated players whose sets at majors never said. Only the server may ask. Changes no rows.
create or replace function public.melee_mains(players int[]) returns jsonb
  language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_array(t.player, t.c, t.n)), '[]') from (
    select x.player, x.c, count(*)::int as n
    from public.melee_sets s
    join public.melee_events e on e.event_id = s.event_id and e.start_at > now() - interval '2 years'
    cross join lateral (values (s.p1, s.c1), (s.p2, s.c2)) as x (player, c)
    where (s.p1 = any (players) or s.p2 = any (players)) and x.player = any (players) and x.c is not null
    group by 1, 2
  ) t
$$;
revoke all on function public.melee_mains(int[]) from public, anon, authenticated;
grant execute on function public.melee_mains(int[]) to service_role;
