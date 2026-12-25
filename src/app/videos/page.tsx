// Trending videos (round 1642): the week's full-length Smash videos gaining views fastest on YouTube, by game. Each
// plays here in YouTube's own player, so the view counts for its maker. The list is collected in the background
// (lib/trendingVideos.ts); this page only reads it.
import type { Metadata } from "next";
import Link from "next/link";
import { after, connection } from "next/server";
import { Suspense } from "react";
import GameBadge from "@/components/GameBadge";
import EmbedPlayer from "@/components/highlights/EmbedPlayer";
import LocalTime from "@/components/ui/LocalTime";
import NewTab from "@/components/ui/NewTab";
import PageHeader from "@/components/ui/PageHeader";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { toEmbed } from "@/lib/embeds";
import { GAME_KEYS, GAMES, type GameKey } from "@/lib/games";
import { LangProvider, T } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import { pageMeta } from "@/lib/siteMeta";
import { getTrendingGames, getTrendingVideos, refreshTrending } from "@/lib/trendingVideos";

export const metadata: Metadata = pageMeta("Trending Smash Bros. videos this week", "The Super Smash Bros. videos gaining views fastest on YouTube this week: sets, guides and combo videos for Melee, Ultimate and Project+.");

async function List({ searchParams }: { searchParams: PageProps<"/videos">["searchParams"] }) {
  const sp = await searchParams;
  const game = typeof sp.game === "string" && (GAME_KEYS as readonly string[]).includes(sp.game) ? (sp.game as GameKey) : null;
  const [found, withVideos, t, lang] = await Promise.all([getTrendingVideos(game, 24).catch(() => null), getTrendingGames().catch(() => null), getT(), getLang()]);
  // A tab for each game that has a video this week (round 1658: Smash 64 and Smash 4 opened an empty page), and for
  // the game that was asked for. Every game when that can't be told.
  const tabs = GAME_KEYS.filter((g) => !withVideos || withVideos.includes(g) || g === game);
  // Collects again in the background when the list is six hours old. It reads the clock, which a page may only do
  // once it is being made for a real visit.
  await connection();
  after(() => refreshTrending(undefined, { fromPageView: true }));
  const videos = found ?? [];
  const compact = new Intl.NumberFormat(lang, { notation: "compact", maximumFractionDigits: 1 });
  return (
    <LangProvider lang={lang}>
      {tabs.length > 0 && (
        <nav aria-label={t("media.vods.games")} className="flex flex-wrap gap-2">
          <Link href="/videos" aria-current={!game ? "page" : undefined} className="chip">{t("media.vods.allGames")}</Link>
          {tabs.map((g) => (
            <Link key={g} href={`/videos?game=${g}`} aria-current={game === g ? "page" : undefined} className="chip">{GAMES[g].short}</Link>
          ))}
        </nav>
      )}
      {videos.length ? (
        <ol className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
          {videos.map((v, i) => {
            const embed = toEmbed(`https://www.youtube.com/watch?v=${v.videoId}`);
            return (
              <li key={v.videoId} className="flex min-w-0 flex-col gap-2">
                {embed && <EmbedPlayer embed={embed} />}
                <div className="flex min-w-0 gap-2.5">
                  <span aria-hidden="true" className="font-display text-xl leading-6 text-brand tabular-nums">{i + 1}</span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="title-plain line-clamp-2 font-semibold leading-snug">{v.title}</h2>
                    <p className="text-meta text-muted">
                      <a href={`https://www.youtube.com/channel/${v.channelId}`} target="_blank" rel="nofollow noopener noreferrer" className="font-semibold hover:text-foreground">{v.channelName}<NewTab /></a>
                      {" · "}
                      {t("media.videos.views", { n: compact.format(v.views) })}
                      {" · "}
                      <LocalTime iso={v.publishedAt} style="date" />
                    </p>
                    <p className="flex flex-wrap items-center gap-1.5 text-meta text-muted">
                      {!game && <GameBadge game={v.game} />}
                      <span className="badge border border-line font-normal">{t(v.source === "channel" ? "media.videos.followed" : "media.videos.found")}</span>
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      ) : found === null ? (
        <p role="alert" className="card p-4 text-sm text-muted">{t("media.char.loadFailed")}</p>
      ) : (
        <p className="card p-4 text-sm text-muted">{t("media.videos.empty")}</p>
      )}
    </LangProvider>
  );
}

export default function VideosPage(props: PageProps<"/videos">) {
  return (
    <section className="flex flex-col gap-4 p-4">
      <PageHeader title={<T k="media.videos.title" />} hint={<T k="media.videos.hint" />} />
      <Suspense fallback={<CardListSkeleton count={4} label="Loading videos…" />}>
        <List searchParams={props.searchParams} />
      </Suspense>
    </section>
  );
}
