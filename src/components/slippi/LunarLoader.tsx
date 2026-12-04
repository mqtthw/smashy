"use client";
// The replay player opened on one of Lunar Melee's games (round 1111, lib/lunar.ts): /replays/watch?lunar=<its id>,
// with &set=<the set's id> when it was opened from a set. Fetches the game (through Smashy's route: see lib/lunar.ts)
// and hands it to the player as if its file had been dropped in; shows whose game it is, the set's other games, and
// the credit to Lunar. With no ?lunar= in the address it does nothing and shows nothing. It reads the address with
// useSearchParams (so going from one game of a set to the next loads the next), which is why the player wraps it in
// Suspense.
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { LUNAR_SITE, fetchLunarReplay, fetchLunarSet, lunarFromSearch, type LunarSet } from "@/lib/lunar";
import NewTab from "@/components/ui/NewTab";
import { LunarCredit, LunarGameLinks } from "./LunarGames";

export default function LunarLoader({ onFile }: { onFile: (file: File) => void }) {
  const t = useT();
  const search = useSearchParams().toString();
  const asked = lunarFromSearch(search);
  const replayId = asked?.replayId ?? null;
  const setId = asked?.setId ?? null;
  // How the last fetch ended, and for which game (a result for another game means this one is still on its way).
  const [done, setDone] = useState<{ replayId: string; ok: boolean } | null>(null);
  const [set, setSet] = useState<LunarSet | null>(null);
  const give = useEffectEvent(onFile);
  useEffect(() => {
    if (!replayId) return;
    let live = true;
    fetchLunarReplay(replayId).then(
      (bytes) => {
        if (!live) return;
        setDone({ replayId, ok: true });
        give(new File([bytes], `lunar-${replayId}.slp`));
      },
      () => {
        if (live) setDone({ replayId, ok: false });
      },
    );
    return () => {
      live = false;
    };
  }, [replayId]);
  // The set it's from, for its other games (the player works without it).
  useEffect(() => {
    if (!setId) return;
    let live = true;
    fetchLunarSet(setId).then(
      (s) => {
        if (live) setSet(s);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [setId]);
  if (!replayId) return null;
  const result = done?.replayId === replayId ? done : null;
  // Only a set that really has this game (the address is anyone's to type).
  const shown = set && set.id === setId && set.games.some((g) => g.replayId === replayId) ? set : null;
  return (
    <div className="card flex flex-col gap-2 p-3">
      {!result && <p className="text-sm text-muted" role="status">{t("play.watch.lunar.loading")}</p>}
      {result && !result.ok && <p className="text-sm text-danger" role="alert">{t("play.watch.lunar.failed")}</p>}
      {shown && (
        <>
          <p className="text-sm font-semibold">
            {[shown.tournament, shown.round, shown.players ? `${shown.players[0]} vs ${shown.players[1]}` : null].filter(Boolean).join(" · ")}
          </p>
          <LunarGameLinks set={shown} current={replayId} />
        </>
      )}
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-meta text-muted">
        <LunarCredit replayId={replayId} />
        {/* Round 1149: Lunar's own player runs the real game in 3D (it can't be framed inside Smashy). */}
        <a href={`${LUNAR_SITE}/replay?id=${replayId}`} target="_blank" rel="noopener noreferrer" className="link">
          {t("media.reels.lunar.real3d")}
          <NewTab />
        </a>
      </p>
    </div>
  );
}
