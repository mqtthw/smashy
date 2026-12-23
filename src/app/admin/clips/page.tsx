import Icon from "@/components/ui/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AdminTabs from "@/components/admin/AdminTabs";
import GameBadge from "@/components/GameBadge";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { CLIPS_OF_WEEK_DAYS } from "@/lib/clipsOfWeek";
import { getClipsOfWeekItems, type ClipItem } from "@/lib/clipsOfWeekData";
import { playerLinks, tweetLinks } from "@/lib/embeds";
import { isGameKey } from "@/lib/games";
import { videoLength } from "@/lib/postVideoLinks";
import { clipUrl, platformName } from "@/lib/reelLinks";
import { isSiteAdmin } from "@/lib/scenes";
import { getUserId } from "@/lib/supabase/server";
import DownloadAll from "./DownloadAll";

export const metadata: Metadata = { title: "Top clips admin", robots: { index: false } };

const TOP = 10;

/** Where a clip's video lives: Smashy's own files (downloadable here) or another site (a link). */
function sources(c: ClipItem, rank: number) {
  if (c.reel) return { uploads: [], links: [{ site: platformName(c.reel.platform), href: clipUrl(c.reel) }] };
  const p = c.post!;
  const uploads = p.media.flatMap((m) => (m.kind === "video" ? [m.video] : [])).map((v, i, all) => {
    const name = `smashy-clip-${rank}-${p.author.handle}${all.length > 1 ? `-${i + 1}` : ""}.mp4`;
    // Supabase's storage sends the file as a download when asked with ?download=<name>.
    return { href: `${v.url}?download=${encodeURIComponent(name)}`, name, length: videoLength(v.durationMs) };
  });
  const links = [
    ...playerLinks(p.body, 3).map((e) => ({ site: e.provider as string, href: e.href })),
    ...tweetLinks(p.body, 2).map((t) => ({ site: "X", href: t.href })),
  ];
  return { uploads, links };
}

async function ClipsAdmin() {
  const userId = await getUserId();
  if (!(await isSiteAdmin(userId))) notFound();
  const clips = await getClipsOfWeekItems(undefined, userId, { limit: TOP, perAuthor: 2 });
  const rows = clips.map((c, i) => ({ clip: c, rank: i + 1, ...sources(c, i + 1) }));
  const files = rows.flatMap((r) => r.uploads);

  return (
    <div className="flex flex-col gap-6">
      <AdminTabs active="clips" />

      <section className="flex flex-col gap-2 text-sm">
        <p className="text-muted">
          The {TOP} most liked clips of the last {CLIPS_OF_WEEK_DAYS} days, for putting together a weekly highlight: posts with a video
          (likes plus reactions) and clips in Reels (likes), two per player or channel at most. The Feed&apos;s &quot;Clips of the week&quot;
          card shows the top 3 of the same list, one each. Teens&apos; posts are never on it. The list updates about every 10 minutes.
        </p>
        <p className="text-meta text-muted">
          Videos uploaded to Smashy can be downloaded here. Clips that are YouTube, Twitch, Streamable or X links stay on those sites:
          open the link and ask the player for the file, or share the link itself. Ask a player before using their clip in a video.
        </p>
        <DownloadAll files={files.map(({ href, name }) => ({ href, name }))} />
      </section>

      {rows.length === 0 ? (
        <p className="card p-4 text-sm text-muted">No clip got a like in the last {CLIPS_OF_WEEK_DAYS} days.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {rows.map(({ clip: c, rank, uploads, links }) => (
            <li key={c.key} className="card flex flex-col gap-2 p-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="w-5 shrink-0 text-center font-bold text-muted">{rank}</span>
                {c.handle ? (
                  <Link href={`/u/${c.handle}`} className="min-w-0 truncate font-semibold hover:underline">{c.tag} <span className="font-normal text-muted">@{c.handle}</span></Link>
                ) : (
                  <span className="min-w-0 truncate font-semibold">{c.tag}</span>
                )}
                {isGameKey(c.game) && <GameBadge game={c.game} />}
                <span className="badge border border-line font-normal">{c.reel ? "Reels" : "Post"}</span>
                <span className="ml-auto shrink-0 font-semibold"><Icon name="heart" filled /> {c.likes}</span>
              </div>
              <p className="line-clamp-2 pl-7 text-muted">{c.words || "(no words)"}</p>
              <div className="flex flex-wrap items-center gap-2 pl-7">
                <Link href={c.href} className="btn btn-sm btn-ghost">{c.reel ? "Open in Reels" : "Open post"}</Link>
                {uploads.map((u) => (
                  <a key={u.href} href={u.href} download={u.name} className="btn btn-sm btn-primary">Download ({u.length})</a>
                ))}
                {links.map((l) => (
                  <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-ghost">On {l.site} <Icon name="external" /></a>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export default function AdminClipsPage() {
  return (
    <section className="flex flex-col gap-4 p-4">
      <header className="pt-2">
        <Link href="/profile" className="text-sm text-muted hover:text-foreground"><Icon name="arrowLeft" /> Profile</Link>
        <h1 className="mt-2 text-2xl font-bold">Site admin</h1>
      </header>
      <Suspense fallback={<CardListSkeleton />}>
        <ClipsAdmin />
      </Suspense>
    </section>
  );
}
