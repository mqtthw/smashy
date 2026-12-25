// A replay clip's own page (round 1043): the clip in the replay player, who made it, the post it's on, and for its
// owner the tools to post, rename or delete it. Anyone who can see the post can see the clip (the database's rule);
// a clip that isn't on a post yet is only visible to its owner.
import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ClipTools from "@/components/slippi/ClipTools";
import ClipView from "@/components/slippi/ClipView";
import { ClipPlayers } from "@/components/slippi/ReplayClipEmbed";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { T } from "@/lib/i18n/client";
import type { ClipPlayer } from "@/lib/replayClip";
import { clip, isUuid, ownPictureMeta } from "@/lib/siteMeta";
import { createGuestClient, hasSupabase } from "@/lib/supabase/guest";
import { createClient, getUserId } from "@/lib/supabase/server";

const players = (raw: unknown): ClipPlayer[] => (Array.isArray(raw) ? (raw as ClipPlayer[]) : []);

// Read as a guest, so a clip that's only on a teen's post (or on no post) never reaches a page title or a preview.
export async function generateMetadata({ params }: PageProps<"/clips/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id) || !hasSupabase()) return { title: "Replay clip" };
  const { data } = await createGuestClient().from("replay_clips").select("title, stage, players").eq("id", id).maybeSingle();
  if (!data) return { title: "Replay clip" };
  const who = players(data.players).map((p) => p.name).join(" vs ");
  return { ...ownPictureMeta(`Replay clip: ${clip(data.title, 70)}`, clip(`${who} on ${data.stage}. Watch it frame by frame on Smashy.`, 200)), alternates: { canonical: `/clips/${id}` } };
}

async function Clip({ params }: PageProps<"/clips/[id]">) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const [{ data: row, error }, viewerId] = await Promise.all([
    supabase
      .from("replay_clips")
      .select("id, title, stage, frames, players, data, user_id, created_at, owner:profiles!replay_clips_user_id_fkey ( tag, handle ), posts:posts!posts_replay_clip_id_fkey ( id, created_at )")
      .eq("id", id)
      .maybeSingle(),
    getUserId(),
  ]);
  if (error) throw error; // a slow database isn't a missing clip: the error page offers to try again
  if (!row) notFound();
  const owner = row.owner as { tag: string; handle: string } | null;
  const post = [...((row.posts as { id: string; created_at: string }[] | null) ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at))[0] ?? null;
  const mine = viewerId === row.user_id;
  return (
    <>
      <header className="flex flex-col gap-1">
        <p className="text-meta font-semibold uppercase tracking-wide text-muted"><T k="play.clip.badge" /></p>
        <h1 className="title-plain text-2xl font-bold [overflow-wrap:anywhere]">{row.title}</h1>
        <ClipPlayers clip={{ players: players(row.players), stage: row.stage, frames: row.frames }} />
        <p className="text-meta text-muted">
          {owner && (
            <>
              <T k="play.clip.by" /> <Link href={`/u/${owner.handle}`} className="font-semibold text-brand">{owner.tag}</Link>
            </>
          )}
          {post && (
            <>
              {" · "}
              <Link href={`/post/${post.id}`} className="font-semibold text-brand"><T k="play.clip.seePost" /></Link>
            </>
          )}
        </p>
      </header>
      <ClipView data={row.data} title={row.title} />
      {mine && <ClipTools id={row.id} title={row.title} postId={post?.id ?? null} />}
      {mine && !post && <p className="text-meta text-muted"><T k="play.clip.privateNote" /></p>}
    </>
  );
}

export default function ClipPage(props: PageProps<"/clips/[id]">) {
  return (
    <article className="flex flex-col gap-4 p-4">
      <Link href="/replays/clips" className="back-link text-meta text-muted hover:text-foreground"><Icon name="chevronLeft" /> <T k="play.clip.mine" /></Link>
      <Suspense fallback={<CardListSkeleton count={2} />}>
        <Clip {...props} />
      </Suspense>
    </article>
  );
}
