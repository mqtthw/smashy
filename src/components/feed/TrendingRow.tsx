import Icon from "@/components/ui/Icon";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { getTrendingVideos } from "@/lib/trendingVideos";

/**
 * The week's top trending videos as a sideways row (round 1642), each opening the Trending page. Nothing when there
 * are fewer than three or loading fails. `bleed` lets the row run to the screen edges inside a padded parent.
 */
export default async function TrendingRow({ headingId, bleed = false, as: Heading = "h2" }: { headingId: string; bleed?: boolean; as?: "h2" | "h3" }) {
  const [videos, t] = await Promise.all([getTrendingVideos(null, 6).catch(() => null), getT()]);
  if (!videos || videos.length < 3) return null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className={`flex items-baseline justify-between ${bleed ? "" : "px-4"}`}>
        <Heading id={headingId} className="font-bold">{t("media.videos.title")}</Heading>
        <Link href="/videos" className="-my-1 py-1 text-sm font-semibold text-brand">{t("media.videos.all")}</Link>
      </div>
      <ul className={`scroll-fade flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] ${bleed ? "-mx-4 px-4" : "px-4"}`}>
        {videos.map((v) => (
          <li key={v.videoId} className="w-56 shrink-0">
            <Link href="/videos" className="group flex flex-col gap-1.5">
              <span className="relative block aspect-video overflow-hidden rounded-[4px] bg-black">
                {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own still picture */}
                <img src={`https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
                  <span className="flex size-10 items-center justify-center rounded-[4px] bg-black/60 pl-0.5 text-lg text-white group-hover:bg-black/75"><Icon name="triangleRight" /></span>
                </span>
              </span>
              <span className="line-clamp-2 text-sm font-semibold leading-snug">{v.title}</span>
              <span className="truncate text-meta text-muted">{v.channelName}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
