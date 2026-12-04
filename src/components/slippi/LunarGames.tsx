"use client";
// A set's games on Lunar Melee, offered from Smashy's set page (round 1111, lib/lunar.ts): when Lunar has the set
// (linked by its start.gg number), a row of "Game 1, 2, 3" links that play each one back in Smashy's replay player.
// The visitor's browser asks Lunar itself; while it hasn't answered, or it has nothing, or it can't be reached,
// nothing shows.
import Link from "next/link";
import { useEffect, useState } from "react";
import NewTab from "@/components/ui/NewTab";
import { useT } from "@/lib/i18n/client";
import { LUNAR_SITE, fetchLunarSet, lunarWatchPath, type LunarSet } from "@/lib/lunar";

/** The games of `set` as links; `current`: the one being watched (shown as picked, not a link to itself). */
export function LunarGameLinks({ set, current }: { set: LunarSet; current?: string }) {
  const t = useT();
  return (
    <ul className="flex flex-wrap gap-2">
      {set.games.map((g) => (
        <li key={g.replayId}>
          <Link href={lunarWatchPath(g.replayId, set.id)} aria-current={g.replayId === current ? "page" : undefined} className="chip py-1 text-sm">
            {t("play.watch.lunar.game", { n: g.n })}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** "Replays from Lunar Melee", linked: the credit Lunar asks for where its data is shown. */
export function LunarCredit({ replayId }: { replayId?: string }) {
  const t = useT();
  return (
    <a href={replayId ? `${LUNAR_SITE}/replay?id=${replayId}` : LUNAR_SITE} target="_blank" rel="noopener noreferrer" className="link text-meta">
      {t("play.watch.lunar.credit")}
      <NewTab />
    </a>
  );
}

export default function LunarGames({ id, className = "" }: { id: string; className?: string }) {
  const t = useT();
  const [set, setSet] = useState<LunarSet | null>(null);
  useEffect(() => {
    let live = true;
    fetchLunarSet(id).then(
      (s) => {
        if (live) setSet(s);
      },
      () => {}, // Lunar can't be reached: the page is whole without this
    );
    return () => {
      live = false;
    };
  }, [id]);
  if (!set) return null;
  return (
    <section aria-labelledby="lunar-games" className={`flex flex-col gap-2 ${className}`}>
      <h2 id="lunar-games" className="font-bold">{t("play.watch.lunar.title")}</h2>
      <LunarGameLinks set={set} />
      <p className="text-meta text-muted">
        {t("play.watch.lunar.note")} <LunarCredit />
      </p>
    </section>
  );
}
