"use client";
// Guess the major's picture (round 1176, lib/finalsScene.ts has the rules): the day's grand finals, before the answer.
// Melee: the two finalists' characters facing off, drawn by the replay player from the game's animations; or, where
// Lunar Melee has the set, the last ten seconds of the real grand finals. Other games (and anywhere the Melee pictures
// can't be drawn): the finalists' stock icons. The characters are the ones played in the set (`fromSet`), or each
// finalist's main at majors when start.gg has none for the set; the line under the picture says which. The names are the top two of the top 8 already on the page.
import { useEffect, useMemo, useState } from "react";
import { LunarCredit, ReplayQuizClip, fitNames } from "@/components/arcade/replayQuiz";
import { useFigures } from "@/components/slippi/replayHooks";
import { faceOffWatch, meleeIds, tauntState, type FinalsSide, type SceneLengths } from "@/lib/finalsScene";
import { useT } from "@/lib/i18n/client";
import { fetchLunarReplay } from "@/lib/lunar";
import { sliceWatch } from "@/lib/replayClip";
import type { Watch } from "@/lib/replayWatch";

/** The real set's end: its last ten seconds. */
const LAST = 600;
const nothing = () => {};

export default function FinalsFaceOff({ sides, fromSet, replay }: { sides: [FinalsSide, FinalsSide]; fromSet: boolean; replay: string | null }) {
  const t = useT();
  const pair = useMemo(() => sides.map((s) => ({ name: s.name, character: s.characters[0] ?? "" })), [sides]);
  const still = useMemo(() => faceOffWatch(pair), [pair]);
  const { figures, ready } = useFigures(still);
  // Once the animations are in, their lengths: the standing loop and the taunt of each side.
  const scene = useMemo(() => {
    if (!still || !ready) return null;
    const lengths = pair.map((p, i): SceneLengths => {
      const f = figures[meleeIds(p.character)?.internal ?? -1];
      const count = (state: number) => f?.states[f.names[state] ?? ""]?.length ?? 0;
      return { wait: count(14), taunt: count(tauntState(i === 0 ? 1 : -1)) };
    });
    // No standing animation means the pictures aren't here (the public copy): the icons show instead.
    return lengths.every((l) => l.wait > 0) ? faceOffWatch(pair, lengths) : null;
  }, [still, ready, figures, pair]);
  const [real, setReal] = useState<Watch | null>(null);
  useEffect(() => {
    if (!replay) return;
    let live = true;
    (async () => {
      const { readForWatching } = await import("@/lib/replayWatch");
      const r = await readForWatching(await fetchLunarReplay(replay));
      if (live && "watch" in r && r.watch.frames > 120) setReal(fitNames(sliceWatch(r.watch, r.watch.frames - LAST, r.watch.frames - 1)));
    })().catch(nothing);
    return () => {
      live = false;
    };
  }, [replay]);
  const watch = real ?? scene;
  return (
    <div className="card flex flex-col gap-3 p-4">
      <h2 className="font-bold">{t("history.arcade.major.finals")}</h2>
      {watch ? (
        <>
          <ReplayQuizClip key={real ? "real" : "scene"} watch={watch} stop={0} revealed loop calm onLoaded={nothing} />
          <p className="text-meta text-muted">{t(real ? "history.arcade.major.finalsReal" : fromSet ? "history.arcade.major.finalsScene" : "history.arcade.major.finalsMains")}</p>
          {real && <LunarCredit />}
        </>
      ) : (
        // Round 1625: as tall as the picture that's coming, so the puzzle under it doesn't jump down.
        <div className={`flex flex-wrap items-center justify-center gap-4 py-2 ${still && !ready ? "aspect-[16/10]" : ""}`}>
          {sides.map((s, i) => (
            <div key={i} className="flex items-center gap-4">
              {i > 0 && <span className="text-lg font-black italic text-muted">VS</span>}
              <div className="flex flex-col items-center gap-1">
                <div className="flex gap-1">
                  {/* eslint-disable-next-line @next/next/no-img-element -- small stock icons */}
                  {s.icons.map((src) => <img key={src} src={src} alt="" width={56} height={56} className="h-14 w-14 object-contain" />)}
                </div>
                <span className="text-sm font-semibold">{s.name}</span>
                <span className="text-meta text-muted">{s.characters.join(", ")}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
