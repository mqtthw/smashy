// My clips (round 1043): the replay clips you've saved, newest first, each with its players, stage and length, and
// whether it's on a post. Clips are cut in the replay player (/replays/watch).
import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClipPlayers } from "@/components/slippi/ReplayClipEmbed";
import EmptyState from "@/components/ui/EmptyState";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import LocalTime from "@/components/ui/LocalTime";
import { T } from "@/lib/i18n/client";
import type { ClipPlayer } from "@/lib/replayClip";
import { signInPath } from "@/lib/returnTo";
import { pageMeta } from "@/lib/siteMeta";
import { createClient, getUserId } from "@/lib/supabase/server";

export const metadata: Metadata = pageMeta("My clips", "Your saved Slippi replay clips: watch them frame by frame, post them to the feed, or download a video.");

async function List() {
  const userId = await getUserId();
  if (!userId) {
    return (
      <div className="card flex flex-col items-start gap-2 p-4">
        <p className="text-sm"><T k="play.clip.signInList" /></p>
        <Link prefetch={false} href={signInPath("/replays/clips")} className="btn btn-md btn-primary"><T k="signin.pageTitle" /></Link>
      </div>
    );
  }
  const { data } = await (await createClient())
    .from("replay_clips")
    .select("id, title, stage, frames, players, created_at, posts:posts!posts_replay_clip_id_fkey ( id )")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(300);
  if (!data?.length) return <EmptyState game="melee" title={<T k="play.clip.none" />} />;
  return (
    <ul className="card divide-y divide-line">
      {data.map((c) => (
        <li key={c.id}>
          <Link href={`/clips/${c.id}`} className="flex flex-col gap-1 px-4 py-3 hover:bg-surface">
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate font-bold">{c.title}</span>
              <span className="shrink-0 text-meta text-muted"><LocalTime iso={c.created_at} /></span>
            </span>
            <ClipPlayers clip={{ players: Array.isArray(c.players) ? (c.players as ClipPlayer[]) : [], stage: c.stage, frames: c.frames }} />
            {(c.posts as { id: string }[] | null)?.length ? <span className="text-meta font-semibold text-success"><Icon name="check" /> <T k="play.clip.onFeed" /></span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function MyClipsPage() {
  return (
    <article className="flex flex-col gap-4 p-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold"><T k="play.clip.mine" /></h1>
        <p className="text-sm text-muted"><T k="play.clip.mineSub" /></p>
        <Link href="/replays/watch" className="btn btn-md btn-outline mt-1 self-start">
          <span aria-hidden="true"><Icon name="triangleRight" /></span> <T k="play.watch.open" />
        </Link>
      </header>
      <Suspense fallback={<CardListSkeleton count={3} />}>
        <List />
      </Suspense>
    </article>
  );
}
