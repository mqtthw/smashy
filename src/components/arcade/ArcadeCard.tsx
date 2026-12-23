"use client";
// The Arcade's advert, in the right-hand column on wide screens (the home page and Play) and in the Feed where
// there's no column. Round 947 made it loud ("the design should appeal to clicks"); round 965 (Matthew: "update and
// upgrade the games card") made it live: today's two puzzles as pips with this browser's streak and the clock to
// the next ones. Round 966 cut the rest back (the glyph row, the description, the shortcuts): the card opens the Arcade page (round 967, Matthew: "Play now should take you to /arcade rather than straight to the major game"); before that it opened
// today's unsolved puzzle, or the Arcade once both are done. It reads only the browser's own record.
import IntentLink from "@/components/ui/IntentLink"; // round 1566: the Arcade preloads on touch, not on sight
import { useEffect, useState } from "react";
import GamePhoto from "@/components/arcade/GamePhoto";
import Icon from "@/components/ui/Icon";
import { Pips } from "@/components/arcade/ArcadeBits";
import { clock, dayNumber, liveStreak, readStats, untilNextPuzzle } from "@/lib/arcade";
import { useT } from "@/lib/i18n/client";
import { useStoredState } from "@/lib/useStoredState";

export function ArcadePromo({ className = "" }: { className?: string }) {
  const t = useT();
  const [majorStored] = useStoredState("arcade.major.stats", "");
  const [playerStored] = useStoredState("arcade.player.stats", "");
  // The day and the clock come from the browser once it's showing the page (the server doesn't know either).
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  const day = now === null ? null : dayNumber(now);
  const daily = [{ href: "/arcade/major", stats: readStats(majorStored) }, { href: "/arcade/player", stats: readStats(playerStored) }];
  const done = day === null ? [] : daily.filter((d) => d.stats.last === day);
  const streak = day === null ? 0 : Math.max(...daily.map((d) => liveStreak(d.stats, day)));
  // Round 966 (Matthew: "Way too wordy, I don't like the cards up top, I do like the daily count"): the name, the
  // one line he asked for in round 947, today's count with the streak and the clock, and one button.
  return (
    <IntentLink href="/arcade" className={`arcade-promo ${className}`}>
      {/* The daily puzzle's own picture (Guess the major: whose silhouette is it?), with the name on a slanted plate. */}
      <span className="arcade-promo-art"><GamePhoto name="major" fallback={null} /></span>
      <span className="arcade-promo-title">{t("history.arcade.card.title")}</span>
      <span className="arcade-promo-tag">{t("history.arcade.card.tag")}</span>
      <span className="arcade-promo-foot">
        <span className="arcade-promo-today">
          <span className="arcade-promo-count">
            <Pips results={done.map((d) => d.stats.won)} total={daily.length} />
            {t("history.arcade.card.today", { n: done.length, total: daily.length })}
          {streak > 0 && <span className="arcade-promo-streak"><Icon name="flame" /> {streak}</span>}
          </span>
          <span className="arcade-promo-next">{now === null ? "\u00a0" : t("history.arcade.next", { time: clock(untilNextPuzzle(now)) })}</span>
        </span>
        <span className="arcade-promo-go">{t("history.arcade.card.play")}<Icon name="arrowRight" /></span>
      </span>
    </IntentLink>
  );
}

export default function ArcadeCard() {
  return <ArcadePromo className="m-3 xl:hidden" />;
}
