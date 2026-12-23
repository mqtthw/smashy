import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signInPath } from "@/lib/returnTo";
import { Suspense } from "react";
import EmptyNote from "@/components/social/EmptyNote";
import PageHeader from "@/components/ui/PageHeader";
import PostCard from "@/components/feed/PostCard";
import { unixNow } from "@/lib/format";
import { getSavedPosts } from "@/lib/posts";
import { createClient, getUserId } from "@/lib/supabase/server";
import { FeedSkeleton } from "@/components/ui/Skeleton";
import Icon from "@/components/ui/Icon";
import { LangProvider, T } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("ui.title.saved"), robots: { index: false } };
}

async function Saved() {
  const userId = await getUserId();
  if (!userId) redirect(signInPath("/saved"));
  const supabase = await createClient();
  const [posts, { data: clipRows }, t, lang] = await Promise.all([
    getSavedPosts(userId),
    supabase
      .from("saved_clips")
      .select("clip_id, reel:reels ( title, channel_name, thumbnail_url )")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(60),
    getT(),
    getLang(),
  ]);
  const clips = ((clipRows ?? []) as unknown as { clip_id: string; reel: { title: string; channel_name: string | null; thumbnail_url: string | null } | null }[]).filter((c) => c.reel);
  const now = unixNow();
  if (!posts.length && !clips.length) {
    return (
      <EmptyNote icon="bookmark">
        <b className="block text-title text-foreground">{t("feed.saved.emptyTitle")}</b>
        {t("feed.saved.empty")}
        <span className="mt-4 block"><Link href="/" className="btn btn-md btn-primary">{t("feed.discuss.seeFeed")}</Link></span>
      </EmptyNote>
    );
  }
  return (
    <LangProvider lang={lang}>
      {clips.length > 0 && (
        <section aria-labelledby="saved-clips" className="border-b border-line p-4">
          <h2 id="saved-clips" className="mb-2 font-bold">{t("feed.saved.clips")}</h2>
          <ul className="flex gap-3 overflow-x-auto pb-1">
            {clips.map((c) => (
              <li key={c.clip_id} className="clip-tile-li">
                <Link href={`/reels/${encodeURIComponent(c.clip_id)}`} className="clip-tile">
                  <span className="clip-tile-pic">
                  {c.reel!.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.reel!.thumbnail_url} alt="" loading="lazy" className="clip-tile-img" />
                  ) : (
                    null
                  )}
                  <span className="clip-tile-play" aria-hidden="true"><Icon name="triangleRight" /></span>
                  </span>
                  <span className="clip-tile-text">
                    <span className="clip-tile-title">{c.reel!.title || t("feed.clips.clip")}</span>
                    {c.reel!.channel_name && <span className="truncate text-meta text-muted">{c.reel!.channel_name}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {posts.length > 0 && <div className="flex flex-col divide-y divide-line">{posts.map((p) => <div key={p.id}><PostCard post={p} now={now} viewerId={userId} /></div>)}</div>}
    </LangProvider>
  );
}

export default function SavedPage() {
  return (
    <section className="flex flex-col">
      <div className="border-b border-line p-4 pt-2">
        <PageHeader
          back={<Link href="/profile" className="back-link text-meta text-muted hover:text-foreground"><Icon name="arrowLeft" /> <T k="feed.saved.back" /></Link>}
          title={<T k="feed.saved.title" />}
          hint={<T k="feed.saved.intro" />}
        />
      </div>
      <Suspense fallback={<FeedSkeleton />}>
        <Saved />
      </Suspense>
    </section>
  );
}
