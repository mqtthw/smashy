import Icon from "@/components/ui/Icon";
import Link from "next/link";
import type { Reel } from "@/lib/reels";
import { T } from "@/lib/i18n/client";

/**
 * A sideways row of the top clips, each opening in Reels. `bleed` lets the row run to the screen
 * edges inside a padded parent; `as` is the heading level (h3 when it sits under another heading).
 */
export default function ClipStrip({ reels, headingId, bleed = false, as: Heading = "h2" }: { reels: Reel[]; headingId: string; bleed?: boolean; as?: "h2" | "h3" }) {
  if (reels.length === 0) return null;
  const edge = bleed ? "" : "px-4";
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className={`flex items-baseline justify-between ${edge}`}>
        <Heading id={headingId} className="font-bold"><T k="feed.clips.title" /></Heading>
        <Link href="/reels" className="-my-1 py-1 text-sm font-semibold text-brand"><T k="feed.clips.watch" /></Link>
      </div>
      <ul className={`scroll-fade flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] ${bleed ? "-mx-4 px-4" : "px-4"}`}>
        {reels.map((r) => (
          <li key={r.clipId} className="clip-tile-li">
            <Link href={`/reels/${encodeURIComponent(r.clipId)}`} className="clip-tile">
              <span className="clip-tile-pic">
                {r.thumbnailUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.thumbnailUrl} alt="" loading="lazy" className="clip-tile-img" />
                )}
                <span className="clip-tile-play" aria-hidden="true"><Icon name="triangleRight" /></span>
              </span>
              <span className="clip-tile-text">
                <span className="clip-tile-title">{r.title || <T k="feed.clips.clip" />}</span>
                <span className="truncate text-meta text-muted">{r.channelName ?? r.channelLogin}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
