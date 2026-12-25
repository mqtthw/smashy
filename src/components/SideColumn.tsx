"use client";

// The right-hand column on wide screens (round 500): online brackets today, on the home page only
// (round 899). Phones and tablets never load it: it asks /api/side only once the screen
// is wide enough to show it, and only on the pages that have it.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArcadePromo } from "@/components/arcade/ArcadeCard";
import GameBadge from "@/components/GameBadge";
import { formatEventTime } from "@/lib/format";
import { useLang, useT } from "@/lib/i18n/client";
import type { SideData } from "@/lib/sideColumn";

const WIDE = "(min-width: 1280px)";
const noop = () => () => {};

export default function SideColumn() {
  const t = useT();
  const lang = useLang();
  const [data, setData] = useState<SideData | null>(null);
  const pathname = usePathname();
  // The home page and, since round 965, Play (Matthew: "we should include this right tab on the Play page as well").
  const home = pathname === "/" || pathname === "/play";
  const asked = useRef(false); // once per visit, however often someone comes back to the page

  useEffect(() => {
    if (!home) return;
    const media = window.matchMedia(WIDE);
    const load = () => {
      if (asked.current || !media.matches) return;
      asked.current = true;
      fetch("/api/side")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((d: SideData | null) => {
          if (d) setData(d);
          else asked.current = false; // didn't load: the next visit to the page asks again
        });
    };
    load();
    media.addEventListener("change", load);
    return () => media.removeEventListener("change", load);
  }, [home]);

  // Until the lists arrive, an empty column of the same width holds the space (round 723): the page used to
  // be centered without it, then jump 160 px to the left when it appeared, on every page load.
  // Only the home page fills it, with "Online today" (round 813 moved that list here; the home page hides its
  // own copy on wide screens). Elsewhere it stays empty (rounds 869, 892, 899: reviewers saw nearby events and
  // the same two majors beside every page as a copy-pasted rail). The empty column keeps pages from shifting.
  // Round 1562: nothing is drawn until the page runs in the browser. On Vercel the home page's prebuilt copy is made
  // where the path doesn't read "/" (round 1420 found the same for the phones' bar), so the server left the column out
  // and the browser put it in: React's "page didn't match" error (#418) on every load of smashy.gg, and React drew the
  // column's part of the page again.
  const inBrowser = useSyncExternalStore(noop, () => true, () => false);
  // Round 901: other pages get no column at all, so they sit centred; an empty column left a wide dark strip.
  if (!home || !inBrowser) return null;
  if (!data) return <div aria-hidden="true" className="side-column hidden w-80 shrink-0 print:hidden xl:block" />;

  return (
    <aside aria-label={t("browse.brackets.onlineToday")} className="side-column sticky top-0 hidden h-screen w-80 shrink-0 flex-col gap-4 overflow-y-auto p-4 print:hidden xl:flex">
      {/* The Arcade's daily puzzles (round 944, Matthew: on the right "so it stands out and isn't in the way of
          the feed"). Narrower screens have no column, so the Feed keeps its own card there. */}
      <ArcadePromo />
      {/* Online brackets today (round 813, Matthew: in the side column "so the feed isn't too cluttered"). */}
      {data.online?.length > 0 && (
        <section className="side-panel">
          <div className="side-panel-head">
            <h2>{t("browse.brackets.onlineToday")}</h2>
            <Link href="/events?view=online">{t("browse.brackets.allOnline")}</Link>
          </div>
          <ul>
            {data.online.map((o) => (
              <li key={o.slug}>
                <Link href={o.href} className="side-row">
                  <span className="side-row-games">{o.games.map((g) => <GameBadge key={g} game={g} />)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="side-row-name">{o.name}</span>
                    <span className="side-row-sub">
                      {o.live ? <span className="side-live">{t("browse.live")}</span> : formatEventTime(o.start, o.timezone, lang)}
                      {o.players ? ` · ${t("browse.players", { n: o.players })}` : null}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* Round 1087: the biggest upsets at majors lately, from the ratings from majors (Rankings → Rating). */}
      {data.upsets?.length > 0 && (
        <section className="side-panel">
          <div className="side-panel-head">
            <h2>{t("history.rank.recentUpsets")}</h2>
            <Link href="/rankings?view=rating">{t("history.rank.allRatings")}</Link>
          </div>
          <ul>
            {data.upsets.map((u) => (
              <li key={`${u.winnerId}|${u.at}`}>
                <Link href={`/players/${u.winnerId}`} className="side-row">
                  <span className="side-row-games"><GameBadge game={u.game} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="side-row-name">{t("history.rank.upsetLine", { winner: u.winnerName, loser: u.loserName })}</span>
                    <span className="side-row-sub">{t("history.rank.chance", { pct: Math.max(1, Math.round(u.chance * 100)) })} · {u.majorName}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
