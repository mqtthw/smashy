// The week's Smash events in a Discord channel, every Monday (round 1685). Anyone can pick an area and see the post;
// turning it on takes an account and the channel's webhook link. No bot to add.
import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { Suspense } from "react";
import AllEventsLink from "@/components/events/AllEventsLink";
import RegionPicker from "@/components/RegionPicker";
import SafeForm from "@/components/ui/SafeForm";
import { CardListSkeleton } from "@/components/ui/Skeleton";
import { getBusyCities, getWeekAhead, refreshRegionIfStale } from "@/lib/events";
import { GAMES, MAIN_GAME_KEYS, isGameKey } from "@/lib/games";
import { localeFor } from "@/lib/i18n/core";
import { LangProvider, T } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import { localsPost } from "@/lib/localsPost";
import { regionName } from "@/lib/regions";
import { signInPath } from "@/lib/returnTo";
import { pageMeta } from "@/lib/siteMeta";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserId } from "@/lib/supabase/server";
import { getViewerRegion } from "@/lib/viewerRegion";
import { startLocalsPost, stopLocalsPost } from "./actions";

type Props = PageProps<"/events/discord">;

export const metadata: Metadata = pageMeta(
  "Smash locals in your Discord, every Monday",
  "Your Discord channel gets the week's Super Smash Bros. locals and tournaments in your area every Monday. Free, set up once, no bot to add.",
  { alternates: { canonical: "/events/discord" } },
);

const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : null);

async function Setup({ searchParams }: Pick<Props, "searchParams">) {
  const [sp, userId, t, lang] = await Promise.all([searchParams, getUserId(), getT(), getLang()]);
  const region = await getViewerRegion(userId, one(sp.region));
  const gameParam = one(sp.game);
  const game = isGameKey(gameParam) ? gameParam : null;
  const cities = await getBusyCities(region).catch(() => []);
  const city = one(sp.city)?.slice(0, 80) ?? null;
  const asked = await getWeekAhead(region, city).catch(() => undefined);
  // A city this region doesn't have (an old link): the whole region instead.
  const slug = asked === null ? null : city;
  const week = asked === null && city ? await getWeekAhead(region, null).catch(() => undefined) : asked;
  after(() => refreshRegionIfStale(region));
  const post = week ? localsPost(week, { region, game, lang }) : null;
  const href = (next: { city?: string | null; game?: string | null }) => {
    const q = new URLSearchParams({ region });
    const c = next.city === undefined ? slug : next.city;
    const g = next.game === undefined ? game : next.game;
    if (c) q.set("city", c);
    if (g) q.set("game", g);
    return `/events/discord?${q}`;
  };
  const { data: channels } = userId
    ? await createAdminClient().from("discord_locals").select("id, region, city, game, created_at").eq("created_by", userId).order("created_at").limit(20)
    : { data: null };
  // A small city can be chosen from its own page without being among the busiest.
  const listed = week?.city && !cities.slice(0, 16).some((c) => c.slug === week.city!.slug) ? [week.city, ...cities.slice(0, 15)] : cities.slice(0, 16);

  return (
    <LangProvider lang={lang}>
      <section aria-labelledby="area" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="area" className="font-bold">{t("browse.dl.area")}</h2>
          <RegionPicker current={region} path="/events/discord" />
        </div>
        {listed.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            <li><Link scroll={false} href={href({ city: null })} aria-current={!slug ? "page" : undefined} className="chip">{t("browse.dl.all", { place: regionName(region) })}</Link></li>
            {listed.map((c) => (
              <li key={c.slug}><Link scroll={false} href={href({ city: c.slug })} aria-current={slug === c.slug ? "page" : undefined} className="chip">{c.name}</Link></li>
            ))}
          </ul>
        )}
        <ul className="flex flex-wrap gap-2">
          <li><Link scroll={false} href={href({ game: null })} aria-current={!game ? "page" : undefined} className="chip">{t("browse.cal.allGames")}</Link></li>
          {MAIN_GAME_KEYS.map((g) => (
            <li key={g}><Link scroll={false} href={href({ game: g })} aria-current={game === g ? "page" : undefined} className="chip">{GAMES[g].short}</Link></li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="preview" className="flex flex-col gap-2">
        <h2 id="preview" className="font-bold">{t("browse.dl.preview")}</h2>
        {post ? (
          <div className="card flex flex-col gap-3 border-l-4 border-l-brand p-4 text-sm">
            <Link href={post.href.split(/[?&]ref=/)[0]} className="font-bold hover:underline">{post.title}</Link>
            {post.days.map((d) => (
              <div key={d.label}>
                <p className="font-bold first-letter:uppercase">{d.label}</p>
                <ul className="mt-1 flex flex-col gap-1">
                  {d.rows.map((r) => (
                    <li key={r.href} className="wrap-anywhere"><Link href={r.href.split(/[?&]ref=/)[0]} className="text-brand hover:underline">{r.name}</Link> <span className="text-muted">· {r.detail}</span></li>
                  ))}
                </ul>
              </div>
            ))}
            {post.more > 0 && <p className="text-muted">{t("browse.dl.more", { n: post.more })}</p>}
            <p className="text-meta text-muted">{post.expected && <>{t("browse.dl.expected")}<br /></>}{t("browse.dl.footer")}</p>
          </div>
        ) : (
          <p className="card p-4 text-sm text-muted">{t(week === undefined ? "common.tryAgain" : "browse.dl.quiet")}</p>
        )}
      </section>

      <section aria-labelledby="on" className="card flex flex-col gap-3 p-4">
        <h2 id="on" className="font-bold">{t("browse.dl.on")}</h2>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm marker:text-muted">
          <li>{t("browse.dl.step1")} <b>{t("hostrun.discord.setupPath")}</b></li>
          <li>{t("browse.dl.step2")}</li>
        </ol>
        {userId ? (
          <>
            <SafeForm action={startLocalsPost} className="flex flex-col gap-2 sm:flex-row">
              <input type="hidden" name="region" value={region} />
              <input type="hidden" name="city" value={slug ?? ""} />
              <input type="hidden" name="game" value={game ?? ""} />
              <input type="password" name="link" required autoComplete="off" maxLength={300} aria-label={t("hostrun.discord.linkLabel")} placeholder="https://discord.com/api/webhooks/…" className="field min-w-0 flex-1 px-3 py-2" />
              <button className="btn btn-md btn-primary shrink-0">{t("browse.dl.start")}</button>
            </SafeForm>
            <p className="text-meta text-muted">{t("browse.dl.key")}</p>
          </>
        ) : (
          <Link prefetch={false} href={signInPath(href({}))} className="btn btn-md btn-primary self-start">{t("browse.dl.signIn")}</Link>
        )}
      </section>

      {!!channels?.length && (
        <section aria-labelledby="yours" className="flex flex-col gap-2">
          <h2 id="yours" className="font-bold">{t("browse.dl.yours")}</h2>
          <ul className="card divide-y divide-line text-sm">
            {channels.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0">
                  <span className="block font-semibold wrap-anywhere">
                    {[c.city && c.region === region ? (cities.find((x) => x.slug === c.city)?.name ?? c.city) : c.city, regionName(c.region), isGameKey(c.game) && GAMES[c.game].short].filter(Boolean).join(" · ")}
                  </span>
                  <span className="text-meta text-muted">{t("browse.dl.since", { date: new Date(c.created_at).toLocaleDateString(localeFor(lang), { month: "short", day: "numeric", year: "numeric" }) })}</span>
                </span>
                <SafeForm action={stopLocalsPost}>
                  <input type="hidden" name="id" value={c.id} />
                  <button className="btn btn-sm btn-outline">{t("browse.dl.stop")}</button>
                </SafeForm>
              </li>
            ))}
          </ul>
        </section>
      )}
    </LangProvider>
  );
}

export default function LocalsDiscordPage(props: Props) {
  return (
    <div>
      <AllEventsLink />
      <div className="flex flex-col gap-5 p-4">
        <header>
          <h1 className="text-2xl font-bold"><T k="browse.dl.title" /></h1>
          <p className="text-sm text-muted"><T k="browse.dl.intro" /></p>
        </header>
        <Suspense fallback={<CardListSkeleton count={3} />}>
          <Setup searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
