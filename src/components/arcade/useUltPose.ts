"use client";
// Does it kill?'s painted Ultimate fighters (round 1401, Matthew's goal: "accurate visuals for ultimate di survival and
// other games"): one frame of a fighter as the game draws it (public/outlines/ultimate/kill, tools/ultimate-files/
// build-kill.mjs: standing, launched, or a kill move on the frame its hit comes out), made into a picture the quiz's
// drawing can place. Only with Detailed on; null otherwise, or while it loads, or for a fighter or move without one
// (the drawing keeps the stock icon then).
import { useEffect, useState } from "react";
import { FIGHTER_DETAIL_KEY, figuresReady, loadOutlines, paintFigure, setFighterDetail } from "@/lib/outlines";
import { useStoredState } from "@/lib/useStoredState";
import { ULT_KILL_DRAWN } from "@/lib/ultKill.data";

/** The picture, its size in game units, and where the feet are in it (from its left and top, game units). */
export type UltPose = { url: string; w: number; h: number; footX: number; footY: number };

const PX = 8; // pixels a game unit the picture is made at
const made = new Map<string, UltPose | null>();

export function useUltPose(who: string, state: string, on = true): UltPose | null {
  const key = `${who}|${state}`;
  const [detail] = useStoredState(FIGHTER_DETAIL_KEY, ""); // follows the Plain / Detailed switch
  const wanted = on && detail === "1" && ULT_KILL_DRAWN.includes(who);
  const [, setDone] = useState(""); // set when a picture is made, to draw it
  const setPose = (p: UltPose | null) => {
    made.set(key, p);
    setDone(`${key}|${Date.now()}`);
  };
  useEffect(() => {
    if (!wanted || made.has(key)) return;
    setFighterDetail(true);
    let live = true;
    let timer = 0;
    loadOutlines(who, "ultimate/kill").then((o) => {
      if (!live) return;
      if (!o?.sprites?.frames[state]?.[0]) return setPose(null);
      const started = performance.now();
      const tryPaint = () => {
        if (!live) return;
        if (!figuresReady([o], performance.now() - started)) {
          timer = window.setTimeout(tryPaint, 120);
          return;
        }
        const c = document.createElement("canvas");
        c.width = 60 * PX;
        c.height = 60 * PX;
        const ctx = c.getContext("2d")!;
        const fx = 30 * PX;
        const fy = 45 * PX;
        ctx.translate(fx, fy);
        paintFigure(ctx, o, `ult-kill:${who}`, state, 1, PX / o.unit, "#e8ecff");
        // Cut to what was drawn.
        const { data } = ctx.getImageData(0, 0, c.width, c.height);
        let [x0, y0, x1, y1] = [c.width, c.height, -1, -1];
        for (let y = 0; y < c.height; y++)
          for (let x = 0; x < c.width; x++)
            if (data[(y * c.width + x) * 4 + 3] > 8) {
              if (x < x0) x0 = x;
              if (x > x1) x1 = x;
              if (y < y0) y0 = y;
              if (y > y1) y1 = y;
            }
        if (x1 < 0) return setPose(null);
        const out = document.createElement("canvas");
        out.width = x1 - x0 + 1;
        out.height = y1 - y0 + 1;
        out.getContext("2d")!.drawImage(c, -x0, -y0);
        const p: UltPose = { url: out.toDataURL(), w: out.width / PX, h: out.height / PX, footX: (fx - x0) / PX, footY: (fy - y0) / PX };
        setPose(p);
      };
      tryPaint();
    });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setPose only writes the cache and redraws
  }, [key, who, state, wanted]);
  return wanted ? (made.get(key) ?? null) : null;
}
