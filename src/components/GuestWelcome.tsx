import IntentLink from "@/components/ui/IntentLink";
// Round 1564: every link here preloads its page only when touched, pointed at or focused (IntentLink), not as soon as
// it shows: a guest's home page made about 20 preload requests per visit, each one a billed CDN request.
import { Suspense } from "react";
import TopClips from "@/components/feed/TopClips";
import TrendingRow from "@/components/feed/TrendingRow";
import GameBadge from "@/components/GameBadge";
import { MajorCard } from "@/components/majors/MajorParts";
import { STOCK_ICON_KEYS } from "@/lib/stockIconKeys";
import { getRegionEvents } from "@/lib/events";
import { dateBadgeParts, isRunning, whenLabel } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n/core";
import { getLang, getT } from "@/lib/i18n/server";
import { majorsFor, type Major } from "@/lib/majors";
import { HOME_REGION, regionName } from "@/lib/regions";
import { detectedRegion } from "@/lib/viewerRegion";
import Fold from "@/components/ui/Fold";
import RotatingCharacterIcon from "@/components/RotatingCharacterIcon";
import LiveTicker, { tickerItems } from "@/components/LiveTicker";
import Icon from "@/components/ui/Icon";
import HomePlay from "@/components/HomePlay";
import GamePhoto from "@/components/arcade/GamePhoto";
import NextOnlineCard from "@/components/host/NextOnlineCard";

// The "start here" links at the top (round 654, for visitors from the Reddit posts): Smashy's
// strongest parts, none of which need an account. A row of short links since round 845: as six cards
// with a sales line each, the first screen read like a generic landing page (Reddit: "looks vibe coded").
// No stock line icons on them or the headings below (round 848, Matthew: they give the site away as
// template-made). Round 890: Characters left this row; the header's Characters button (with its rotating stock
// icon and, since round 887, its word on phones) is the one way in, so it isn't said twice. Character pages come first (round 824, Matthew: more
// people will be interested in them than in Smash history, which swapped places with them).
const START: { title: MessageKey; href: string }[] = [
  { title: "ui.guest.t.events", href: "/events" },
  { title: "ui.guest.t.history", href: "/history" },
  { title: "ui.guest.t.newPlayers", href: "/new" },
  { title: "ui.guest.t.reels", href: "/reels" },
  { title: "ui.guest.t.players", href: "/search?tab=players" },
];

// The menu skin's first steps for someone new to Smash (round 908), in the order people take them.
// `art`: a scene painted from the game (the Arcade's card pictures, GamePhoto), cropped by `.menu-art-<name>` in
// look/home.css; the other two show something live instead.
const STEPS: { title: MessageKey; text: MessageKey; href: string; art?: string }[] = [
  { title: "ui.guest.new.s.start", text: "ui.guest.new.s.startText", href: "/new", art: "l-cancel" },
  { title: "ui.guest.new.s.character", text: "ui.guest.new.s.characterText", href: "/games" },
  { title: "ui.guest.new.s.local", text: "ui.guest.new.s.localText", href: "/events" },
  { title: "ui.guest.new.s.watch", text: "ui.guest.new.s.watchText", href: "/reels", art: "exchange" },
  { title: "ui.guest.new.s.history", text: "ui.guest.new.s.historyText", href: "/history", art: "major" },
];

// The fighters on the "Pick a character" entry: four icons that each keep changing (round 914, Matthew:
// "it would be cool for them to rotate"). Every Melee and Ultimate stock icon, dealt into four piles so
// the same fighter is never shown twice at once.
const ALL_FIGHTERS = (["melee", "ultimate"] as const).flatMap((g) => [...(STOCK_ICON_KEYS[g] ?? [])].map((k) => `/stock/${g}/${k}.webp`));
const MENU_FIGHTERS = [0, 1, 2, 3].map((pile) => ALL_FIGHTERS.filter((_, i) => i % 4 === pile));

function notOver<T extends { startAt: number; endAt: number | null }>(list: T[]): T[] {
  const now = Date.now() / 1000;
  return list.filter((t) => (t.endAt ?? t.startAt + 86400) > now);
}


/**
 * What a visitor who isn't signed in sees first: what Smashy is and how to join, then what's
 * happening right now (majors, events near them, online brackets, clips), so the page shows a
 * living scene before it lists features. Everything here is read from data other pages already
 * keep: `majors` are the ones the feed loaded for its live banner.
 */
export default async function GuestWelcome({ majors = [] }: { majors?: Major[] }) {
  // Where the visitor is (roughly, from the request; nothing stored), else Texas, where Smashy started.
  const [detected, t, lang] = await Promise.all([detectedRegion(), getT(), getLang()]);
  const region = detected ?? HOME_REGION;
  // (Round 1054, Matthew: the "Smashy is invite-only during the beta" line under Join went, so the invite switch
  // isn't read here any more; the sign-in page still says what a new player needs.)
  const events = await getRegionEvents(region).catch(() => null);
  const upcoming = notOver(events?.tournaments ?? []).slice(0, 4);
  // The first one running right now gets the big glossy card at the top (round 492); the rest are rows.
  // Only a sizable one (16+ players) gets it (round 881): a 3-player weekly as the biggest thing on the
  // page looked automatic rather than chosen. Smaller live ones are rows with the red date tile.
  const big = (ev: (typeof upcoming)[number]) => Math.max(ev.numAttendees ?? 0, ...ev.events.map((e) => e.numEntrants ?? 0)) >= 16;
  const live = upcoming.find((ev) => isRunning(ev) && big(ev));
  const rows = upcoming.filter((ev) => ev !== live);
  const nextMajors = majorsFor(majors, []).slice(0, 6); // the main games' majors, soonest first
  // The menu skin (round 909): how many tournaments are coming up here, and the ticker's lines (what's on
  // near the visitor, then the majors, then the week's results).
  const comingUp = notOver(events?.tournaments ?? []).length;
  const ticker = tickerItems(events, majors, lang, t);

  return (
    <section aria-labelledby="guest-welcome" className="flex flex-col gap-6 border-b border-line px-4 py-6">
      {/* The top part (round 908): new players first. A numbered
          menu of first steps, each with one line saying what's behind it; the people who already compete
          get their links in a quiet row under it. */}
      <div className="flex flex-col gap-4">
        {/* What's on, running across the top (round 909; its own component since round 915). */}
        <LiveTicker items={ticker} className="-mx-4 -mt-6" />
        {/* The headline alone (round 1053, Matthew: the "Start here." after it and the "free home for the Smash
            community. Five ways in, no account needed." line under it went; the numbered steps say it). */}
        {/* Round 1552 (Matthew, opening Smashy as a newcomer: "it seems useless"): the first screen was only links to
            other pages. Now one line says what Smashy is, and a game plays right here; the steps come after it. */}
        <HomePlay lead={t("ui.guest.lead")} />
        {/* Smashy's own next online bracket, while it's taking sign-ups (round 1615). */}
        <Suspense fallback={null}><NextOnlineCard /></Suspense>
        <h2 id="guest-welcome" className="home-title mt-2">{t("ui.guest.new.headline")}</h2>
        <ol className="menu-list">
          {STEPS.map((s, i) => (
            <li key={s.href}>
              <IntentLink href={s.href} className="menu-bar">
                <span className="menu-bar-count" aria-hidden="true">{i + 1}</span>
                <span className="menu-bar-text">
                  <span className="menu-bar-title">{t(s.title)}</span>
                  <span className="menu-bar-sub">{t(s.text)}</span>
                </span>
                {s.art && <span aria-hidden="true" className={`menu-art menu-art-${s.art}`}><GamePhoto name={s.art} fallback={null} /></span>}
                {/* Something real on the entry: fighters to pick from, how many tournaments are coming up. */}
                {s.href === "/games" && (
                  <span aria-hidden="true" className="menu-icons">
                    {/* Two on a phone (round 1053: four squeezed "Pick a character" onto two lines). */}
                    {MENU_FIGHTERS.map((icons, pile) => (
                      <span key={pile} className={pile >= 2 ? "max-sm:hidden" : undefined}>
                        <RotatingCharacterIcon icons={icons} size={40} />
                      </span>
                    ))}
                  </span>
                )}
                {s.href === "/events" && comingUp === 0 && <span aria-hidden="true" className="menu-icons text-4xl"><Icon name="pin" /></span>}
                {s.href === "/events" && comingUp > 0 && (
                  <span className="menu-bar-local">
                    <span className="menu-bar-local-n">{comingUp}</span>
                    <span className="menu-bar-local-where">{t("ui.guest.new.s.localCount", { region: regionName(region) })}</span>
                  </span>
                )}
              </IntentLink>
            </li>
          ))}
        </ol>
        <div className="compete">
          <p className="compete-links">
            <span className="compete-title">{t("ui.guest.new.already")}</span>
            {START.filter((f) => f.href !== "/new" && f.href !== "/reels" && f.href !== "/history").map((f) => (
              <IntentLink key={f.href} href={f.href} className="link font-semibold">{t(f.title)}</IntentLink>
            ))}
            <IntentLink href="/brackets" className="link font-semibold">{t("browse.events.openAnyBracket")}</IntentLink>
          </p>
          {/* Look up your own tag right here (round 1601): a plain form to the Players search, no script. A player
              who finds their own page has a reason to join: claiming it. */}
          <form action="/search" method="get" className="flex gap-2">
            <input type="hidden" name="tab" value="players" />
            <input name="q" required maxLength={40} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder={t("ui.guest.tag.placeholder")} aria-label={t("ui.guest.tag.placeholder")} className="field min-w-0 flex-1" />
            <button className="btn btn-md btn-outline shrink-0">{t("ui.guest.tag.go")}</button>
          </form>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <IntentLink href="/signin" className="btn btn-md btn-primary">{t("ui.guest.join")}</IntentLink>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <IntentLink href="/signin" className="font-semibold text-foreground hover:underline">{t("ui.guest.signIn")}</IntentLink>
            <IntentLink href="/about" className="text-muted hover:text-foreground hover:underline">{t("ui.guest.whatIs")}</IntentLink>
          </span>
        </div>
      </div>

      {nextMajors.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <h3 className="font-bold">{t("ui.guest.majors")}</h3>
            <IntentLink href="/events" className="text-sm font-semibold text-brand">{t("ui.guest.allEvents")}</IntentLink>
          </div>
          <div className="scroll-fade -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {nextMajors.map((m) => <MajorCard key={m.slug} m={m} />)}
          </div>
        </div>
      )}

      {upcoming.length > 0 && (
        <Fold id="home-coming-up" heading={<h3 className="font-bold">{t("ui.guest.comingUp", { region: regionName(region) })}</h3>}>
          {live && (
            <IntentLink href={`/events/${live.slug}`} className="hero-card flex flex-col gap-2 p-4">
              <span className="relative text-meta font-bold">
                {whenLabel(live, undefined, lang)}{live.city ? ` · ${live.city}` : ""}
              </span>
              <span className="relative text-2xl leading-tight font-bold">{live.name}</span>
              {/* With how many are playing (round 894): the card was a big red block with little in it. */}
              <span className="relative flex flex-wrap items-center gap-2 text-sm [&_.badge]:bg-white/90 [&_.badge]:text-[#2a0b0a]">
                {[...new Set(live.events.map((e) => e.game))].slice(0, 3).map((g) => <GameBadge key={g} game={g} />)}
                <span className="text-white/85">{t("browse.players", { n: Math.max(live.numAttendees ?? 0, ...live.events.map((e) => e.numEntrants ?? 0)) })}</span>
              </span>
            </IntentLink>
          )}
          {rows.length > 0 && (
            <ul className="card flex flex-col divide-y divide-line">
              {rows.map((ev) => {
                const d = dateBadgeParts(ev.startAt, ev.timezone, lang);
                return (
                  <li key={ev.id}>
                    <IntentLink href={`/events/${ev.slug}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-surface">
                      <span className="date-bubble" aria-hidden="true">
                        <span className="text-[0.625rem] font-bold text-brand">{d.month}</span>
                        <span className="text-lg font-bold">{d.day}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{ev.name}</span>
                        <span className={`block truncate text-sm ${isRunning(ev) ? "font-semibold text-brand" : "text-muted"}`}>{whenLabel(ev, undefined, lang)}{ev.city ? ` · ${ev.city}` : ""}</span>
                      </span>
                      <span className="flex shrink-0 gap-1">{[...new Set(ev.events.map((e) => e.game))].slice(0, 2).map((g) => <GameBadge key={g} game={g} />)}</span>
                    </IntentLink>
                  </li>
                );
              })}
            </ul>
          )}
          <IntentLink href="/events" className="link self-start text-sm">{detected ? t("ui.guest.allEvents") : t("ui.guest.pickRegion")}</IntentLink>
        </Fold>
      )}

      <Suspense fallback={null}>
        <TopClips headingId="guest-clips" bleed as="h3" />
      </Suspense>
      {/* The week's trending YouTube videos (round 1642). */}
      <Suspense fallback={null}>
        <TrendingRow headingId="guest-videos" bleed as="h3" />
      </Suspense>

    </section>
  );
}
