"use client";
// A Melee player's Lucky Stats rating, rank and advanced stats, with the credit their API terms ask for (round 1113,
// lib/luckyStats.ts). Asked for only when it scrolls near the screen (useLuckyOnView). Shows nothing while loading,
// or when Lucky Stats has nothing or can't answer.
import NewTab from "@/components/ui/NewTab";
import { useT } from "@/lib/i18n/client";
import { luckyHasStats, type LuckyPlayer } from "@/lib/luckyStatsPlayer";
import { useLuckyOnView } from "./useLuckyOnView";

export default function LuckyStatsCard({ playerId }: { playerId: string }) {
  const t = useT();
  // Smashy's own route sends what lib/luckyStatsPlayer.ts already checked on the server.
  const { spot, data: player } = useLuckyOnView(`/api/luckystats/player/${playerId}`, (json) => {
    const p = (json as { player?: LuckyPlayer | null }).player ?? null;
    return luckyHasStats(p) ? p : null;
  });

  if (!player) return <div ref={spot} aria-hidden className="h-px" />;
  const int = (n: number) => Math.round(n).toLocaleString();
  return (
    <section aria-labelledby="lucky-title" className="m-4 card flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="lucky-title" className="text-meta font-semibold uppercase tracking-wide text-muted">{t("people.lucky.title")}</h2>
        <a href={player.url} target="_blank" rel="noopener" className="link text-meta">{t("people.lucky.open")}<NewTab /></a>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {player.elo !== null && (
          <div>
            <dt className="text-meta text-muted">{t("people.lucky.rating")}</dt>
            <dd className="text-xl font-bold tabular-nums">{int(player.elo)}</dd>
            {player.eloRank !== null && <dd className="text-meta text-muted">{t("people.lucky.worldRank", { rank: int(player.eloRank) })}</dd>}
          </div>
        )}
        {player.points !== null && (
          <div>
            <dt className="text-meta text-muted">{t("people.lucky.points")}</dt>
            <dd className="text-xl font-bold tabular-nums">{int(player.points)}</dd>
            <dd className="text-meta text-muted">
              {[player.pointsRank !== null ? `#${int(player.pointsRank)}` : null, player.className].filter(Boolean).join(" · ")}
            </dd>
          </div>
        )}
        {player.region && player.regionRank !== null && (
          <div>
            <dt className="text-meta text-muted">{t("people.lucky.region")}</dt>
            <dd className="text-xl font-bold tabular-nums">#{int(player.regionRank)}</dd>
            <dd className="text-meta text-muted">{player.region}</dd>
          </div>
        )}
      </dl>
      {player.advanced && (
        <div>
          <p className="text-meta text-muted">{t("people.lucky.advanced", { games: int(player.advanced.games) })}</p>
          <dl className="mt-1 grid grid-cols-4 gap-2 text-center">
            {([["OPK+", player.advanced.opk], ["DEF+", player.advanced.def], ["NEU+", player.advanced.neutral], ["OVR+", player.advanced.overall]] as const).map(([label, v]) => (
              <div key={label} className="rounded-lg bg-surface py-1.5">
                <dt className="text-meta text-muted">{label}</dt>
                <dd className={`font-bold tabular-nums ${v >= 100 ? "text-foreground" : "text-muted"}`}>{int(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <p className="text-meta text-muted">{t("people.lucky.credit")}</p>
    </section>
  );
}
