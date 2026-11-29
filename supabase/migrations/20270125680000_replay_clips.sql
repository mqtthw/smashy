-- Replay clips (round 1043, Matthew: "allow users to create clips from a replay and be able to post them to the feed,
-- save them"). A clip is a stretch of a Slippi replay (at most 30 seconds) cut in the replay player and kept as the
-- player's own data, not as a video: where each character is and what they're doing each frame, and their
-- controllers (lib/replayClip.ts). It's small text (packed, compressed; a 30-second singles clip is about 20 KB), so no
-- video processing and next to no storage.
--
-- Saved clips are private to their owner ("My clips"). Posting one to the feed puts it on a post: from then on
-- anyone who can see that post can watch the clip, by the posts table's own rules (teen posts need a Smashy profile,
-- removed posts only to their author, blocks). A clip is only ever on its owner's posts.
--
-- New table and a new post column; nothing existing changes or is deleted. Safe to run again.

create table if not exists public.replay_clips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- The owner's name for it ("Ken combo off the ledge"), shown on the clip and in My clips.
  title text not null check (char_length(title) between 1 and 80),
  -- For the card before the clip itself loads: the stage's name, its length, and the players (port, name,
  -- character number, colour), from the packed clip.
  stage text not null check (char_length(stage) <= 60),
  frames int not null check (frames between 30 and 1800),
  players jsonb not null check (jsonb_typeof(players) = 'array' and jsonb_array_length(players) between 1 and 4),
  -- The clip: packed, gzipped, base64 (the server checks it unpacks before saving).
  data text not null check (char_length(data) between 16 and 600000),
  created_at timestamptz not null default now()
);
create index if not exists replay_clips_user_idx on public.replay_clips (user_id, created_at desc);

alter table public.posts add column if not exists replay_clip_id uuid references public.replay_clips (id) on delete set null;
create index if not exists posts_replay_clip_idx on public.posts (replay_clip_id) where replay_clip_id is not null;
grant insert (replay_clip_id) on public.posts to authenticated;

-- A post can only carry its own author's clip.
create or replace function private.post_clip_is_mine() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if new.replay_clip_id is not null
     and not exists (select 1 from public.replay_clips c where c.id = new.replay_clip_id and c.user_id = new.author_id) then
    raise exception 'That clip isn''t yours' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.post_clip_is_mine() from public;
drop trigger if exists posts_clip_is_mine on public.posts;
create trigger posts_clip_is_mine before insert or update of replay_clip_id on public.posts
  for each row execute function private.post_clip_is_mine();

-- Limits: 40 new clips a day and 300 kept, a member.
create or replace function private.replay_clip_limits() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.replay_clips where user_id = new.user_id and created_at > now() - interval '1 day') >= 40 then
    raise exception 'Too many clips today' using errcode = 'P0001', hint = 'clips_daily';
  end if;
  if (select count(*) from public.replay_clips where user_id = new.user_id) >= 300 then
    raise exception 'Too many clips kept' using errcode = 'P0001', hint = 'clips_kept';
  end if;
  return new;
end;
$$;
revoke all on function private.replay_clip_limits() from public;
drop trigger if exists replay_clips_limits on public.replay_clips;
create trigger replay_clips_limits before insert on public.replay_clips
  for each row execute function private.replay_clip_limits();

alter table public.replay_clips enable row level security;
revoke all on public.replay_clips from anon, authenticated;
grant select on public.replay_clips to anon, authenticated;
grant insert (user_id, title, stage, frames, players, data) on public.replay_clips to authenticated;
grant update (title) on public.replay_clips to authenticated;
grant delete on public.replay_clips to authenticated;

drop policy if exists "Clips: your own, or on a post you can see" on public.replay_clips;
create policy "Clips: your own, or on a post you can see" on public.replay_clips for select to anon, authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.posts p where p.replay_clip_id = replay_clips.id));
drop policy if exists "Clips: add your own" on public.replay_clips;
create policy "Clips: add your own" on public.replay_clips for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Clips: rename your own" on public.replay_clips;
create policy "Clips: rename your own" on public.replay_clips for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Clips: delete your own" on public.replay_clips;
create policy "Clips: delete your own" on public.replay_clips for delete to authenticated
  using (user_id = (select auth.uid()));
-- Not while suspended (as on every table members write to, round 768).
drop policy if exists "Not while suspended (add)" on public.replay_clips;
create policy "Not while suspended (add)" on public.replay_clips as restrictive for insert to authenticated
  with check (not (select private.is_suspended()));
drop policy if exists "Not while suspended (change)" on public.replay_clips;
create policy "Not while suspended (change)" on public.replay_clips as restrictive for update to authenticated
  using (not (select private.is_suspended())) with check (not (select private.is_suspended()));
