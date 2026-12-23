// The ticker (round 909 on the guest front page; its own piece and on the signed-in Feed since round
// 915, Matthew: "I really like the rotating bar"): what's on near you, the next majors and the week's
// results, running right to left, each a link. It waits while pointed at; people who ask for less
// motion get a row they can scroll. The look is `.ticker` in look/home.css.
// Round 1564: its links preload only when touched or pointed at (IntentLink): running past, each one used to preload
// as it came into view, two billed requests per event per visit.
import IntentLink from "@/components/ui/IntentLink";
import { MajorDates } from "@/components/majors/MajorText";
import { getRegionEvents, type TexasEvents } from "@/lib/events";
import { isRunning, whenLabel } from "@/lib/format";
import { getLang, getT } from "@/lib/i18n/server";
import { majorsFor, type Major } from "@/lib/majors";
import { getViewerRegion } from "@/lib/viewerRegion";
import type { GameKey } from "@/lib/games";

export type TickerItem = { href: string; label: React.ReactNode; name: string; live?: boolean; games: GameKey[] };

/** The games at an event, each once, at most three: the coloured marks before its date. */
const gamesOf = (events: { game: GameKey }[]) => [...new Set(events.map((e) => e.game))].slice(0, 3);

/** The ticker's lines: up to four coming up or running in the region, the next six majors, the week's top three results. */
export function tickerItems(events: TexasEvents | null, majors: Major[], lang: string, t: Awaited<ReturnType<typeof getT>>): TickerItem[] {
  const now = Date.now() / 1000;
  const upcoming = (events?.tournaments ?? []).filter((ev) => (ev.endAt ?? ev.startAt + 86400) > now).slice(0, 4);
  return [
    ...upcoming.map((ev) => ({ href: `/events/${ev.slug}`, label: whenLabel(ev, undefined, lang), name: ev.name, live: isRunning(ev), games: gamesOf(ev.events) })),
    ...majorsFor(majors, []).slice(0, 6).map((m) => ({ href: `/events/${m.slug}`, label: m.live ? t("browse.majors.happeningNow") : <MajorDates m={m} />, name: m.name, live: m.live, games: (m.games as GameKey[]).slice(0, 3) })),
    ...(events?.recent ?? []).slice(0, 3).map((ev) => ({ href: `/events/${ev.slug}`, label: t("ui.guest.results"), name: ev.name, games: gamesOf(ev.events) })),
  ].filter((it, i, all) => all.findIndex((o) => o.href === it.href) === i);
}

export default function LiveTicker({ items, className = "" }: { items: TickerItem[]; className?: string }) {
  if (!items.length) return null;
  return (
    <div className={`ticker ${className}`}>
      {/* The soft ends fade the names, not the strip: the strip stays solid from edge to edge. */}
      <div className="ticker-window">
        <div className="ticker-track">
          {/* The second copy only makes the loop seamless. */}
          {[0, 1].map((copy) => (
            <ul key={copy} aria-hidden={copy === 1} className="flex shrink-0">
              {items.map((it) => (
                <li key={it.href} className="shrink-0">
                  <IntentLink href={it.href} tabIndex={copy === 1 ? -1 : undefined} className="ticker-item">
                    <span aria-hidden="true" className="game-marks">{it.games.map((g) => <span key={g} style={{ background: `var(--${g})` }} />)}</span>
                    <span className={it.live ? "ticker-when ticker-live" : "ticker-when"}>{it.label}</span>
                    <span className="ticker-name">{it.name}</span>
                  </IntentLink>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The ticker for someone signed in: their own region's events (their profile's, else where they seem to be). */
export async function FeedTicker({ userId, majors }: { userId: string; majors: Major[] }) {
  // An extra on the Feed: if the region or its events can't be read, the Feed shows without it.
  const [region, t, lang] = await Promise.all([getViewerRegion(userId).catch(() => null), getT(), getLang()]);
  const events = region ? await getRegionEvents(region).catch(() => null) : null;
  return <LiveTicker items={tickerItems(events, majors, lang, t)} />;
}
