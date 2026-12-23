"use client";
// Two Melee players' record against each other on Lucky Stats (round 1118, lib/luckyStats.ts): offline sets, locals
// included, beside Smashy's own head-to-heads (majors, or recent sets). With both ratings and the credit Lucky Stats'
// terms ask for. Loads when scrolled near (useLuckyOnView); nothing when they haven't played or Lucky Stats can't say.
import Versus, { leadOf } from "@/components/stats/Versus";
import { useLuckyOnView } from "./useLuckyOnView";
import { useT } from "@/lib/i18n/client";
import { luckyH2hPlayed, type LuckyH2h } from "@/lib/luckyStatsH2h";

type Side = { id: string; name: string };

export default function LuckyHeadToHead({ a, b, className = "" }: { a: Side; b: Side; className?: string }) {
  const t = useT();
  // Smashy's own route sends what lib/luckyStatsH2h.ts already checked on the server.
  const { spot, data: h2h } = useLuckyOnView(`/api/luckystats/h2h/${a.id}/${b.id}`, (json) => {
    const h = (json as { h2h?: LuckyH2h | null }).h2h ?? null;
    return luckyH2hPlayed(h) ? h : null;
  });
  if (!h2h) return <div ref={spot} aria-hidden className="h-px" />;
  const rating = (n: number | null) => (n === null ? null : Math.round(n).toLocaleString());
  return (
    <section className={`card flex flex-col gap-3 p-4 ${className}`}>
      <p className="text-meta font-bold uppercase text-muted">{t("people.lucky.h2hTitle")}</p>
      <Versus left={<span className="duel-name">{a.name}</span>} right={<span className="duel-name">{b.name}</span>} a={h2h.aWins} b={h2h.bWins} lead={leadOf(h2h.aWins, h2h.bWins)} bar />
      {(h2h.aElo !== null || h2h.bElo !== null) && (
        <p className="text-sm text-muted tabular-nums">
          {t("people.lucky.h2hRatings", { a: a.name, aRating: rating(h2h.aElo) ?? "–", b: b.name, bRating: rating(h2h.bElo) ?? "–" })}
        </p>
      )}
      <p className="text-meta text-muted">{t("people.lucky.h2hNote")}</p>
    </section>
  );
}
