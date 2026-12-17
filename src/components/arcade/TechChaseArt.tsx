"use client";
// The tech-chase trainer's picture (round 976, Matthew: "Now can we update the Techchase Trainer Card"): the real
// outlines the trainer uses (lib/outlines.ts), moving. Fox techs in place, rolls forward, stands, rolls back, misses
// a tech and gets up, on the game's own frames and roll paths (techChase.data.ts); Marth waits to chase. Since round
// 1104 painted from the game, as the trainer draws them, on a canvas the size of the other pictures (200 x 110). Until the outlines
// load, or where they aren't served (the public copy), the plain picture given as `fallback` shows. With reduced
// motion: one frame, mid-roll. Round 1171 (Matthew: "needs to look better with the detailed graphics"): with Graphics
// on Detailed, on Final Destination as the game draws it, as wide as its card and closer in.
import { useEffect, useRef, useState } from "react";
import { loadOutlines, type Outlines, loopFrame } from "@/lib/outlines";
import { holdStill, paintAt, useCardWidth, type CardShot, useNearScreen } from "./cardPaint";
import { drawStageArt } from "@/lib/stageDraw";
import { TECH_DATA } from "@/lib/techChase.data";
import { playFrames } from "@/lib/frameLoop";
import { cardsFile, type CardFigure } from "@/lib/cardFigures";

const H = 110;
const GROUND = 96;
const SCALE = 1.1 * 4; // canvas units a game unit: Fox about 72 tall
// Across from the middle (the canvas is as wide as its card, 200 or more).
const OPP_X = 24;
const MARTH_X = -50;
const ROLL = 44; // pixels a roll travels here (the trainer's spots are further apart)
const fox = TECH_DATA.fox;
// The loop: [the game's state, how many frames, which way it rolls].
const LOOP: [state: string, frames: number, roll: number][] = [
  ["Passive", fox.tech.frames, 0],
  ["Wait", 24, 0],
  ["PassiveStandF", fox.techRoll.frames, 1],
  ["Wait", 24, 0],
  ["PassiveStandB", fox.techRoll.frames, -1],
  ["Wait", 24, 0],
  ["DownBoundU", fox.bounce.up, 0],
  ["DownWaitU", 20, 0],
  ["DownStandU", fox.up.stand.frames, 0],
  ["Wait", 30, 0],
];
const LENGTH = LOOP.reduce((n, [, f]) => n + f, 0);

/** Where the loop is on frame `t`: the state, its frame and how far across Fox is. */
function at(t: number): { state: string; frame: number; x: number } {
  let x = 0;
  let k = t % LENGTH;
  for (const [state, frames, roll] of LOOP) {
    if (k < frames) {
      const path = roll === 1 ? fox.techRoll.path : roll === -1 ? fox.techRoll.pathBack : null;
      return { state, frame: k + 1, x: x + (path ? roll * ROLL * path[Math.min(path.length - 1, k)] : 0) };
    }
    x += roll * ROLL;
    k -= frames;
  }
  return { state: "Wait", frame: 1, x: 0 };
}

/** What this card plays (round 1567, lib/cardFigures.ts): the fighters' small files hold just these. */
export function CARD_STATES(): CardFigure[] {
  return [{ set: "trainers", who: "fox", states: [...new Set(LOOP.map(([state]) => state))] }, { set: "trainers", who: "marth", states: ["Wait"] }];
}

export default function TechChaseArt({ fallback, ratio = 2, still }: { fallback: React.ReactNode } & CardShot) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [figs, setFigs] = useState<{ fox: Outlines; marth: Outlines } | null>(null);
  const W = useCardWidth(canvas, H, !!figs);
  const [probe, near] = useNearScreen(still !== undefined); // round 1560: only when its card is about to be seen
  useEffect(() => {
    if (!near) return;
    let live = true;
    Promise.all([loadOutlines(cardsFile("fox")), loadOutlines(cardsFile("marth"))]).then(([f, m]) => {
      if (live && f && m) setFigs({ fox: f, marth: m });
    });
    return () => {
      live = false;
    };
  }, [near]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !figs) return;
    const ink = "#12102e";
    // A plain white rim draws as a soft dark edge (lib/outlines.ts paintFigure), which reads on the card's colour.
    const rim = "#ffffff";
    const drawAt = (t: number) => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const mid = W / 2;
      // Final Destination as the game draws it, its floor (height 0) under their feet; else a line for the floor.
      const stage = drawStageArt(ctx, "fd", (x) => mid + x * SCALE, (y) => GROUND - y * SCALE, undefined, undefined, undefined, undefined, still !== undefined);
      if (!stage) {
        ctx.fillStyle = ink;
        ctx.fillRect(mid - 86, GROUND, 172, 5);
      }
      const idle = loopFrame(figs.marth, "Wait", t); // Marth's idle loop (round 1036)
      paintAt(ctx, figs.marth, "marth", "Wait", idle, mid + MARTH_X, GROUND, 1, SCALE, rim);
      const step = at(t);
      // Standing between techs: Fox's idle loop (round 1036).
      const now = step.state === "Wait" ? { ...step, frame: loopFrame(figs.fox, "Wait", t) } : step;
      paintAt(ctx, figs.fox, "fox", now.state, now.frame, mid + OPP_X + now.x, GROUND, 1, SCALE, rim);
    };
    if (still !== undefined) return holdStill(drawAt, still);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return holdStill(drawAt, fox.tech.frames + 24 + 20); // mid forward roll
    // Each game frame once, only while on screen (round 1060, lib/frameLoop.ts).
    return playFrames(ctx.canvas, drawAt);
  }, [figs, ratio, still, W]);
  if (!figs) return <>{fallback}<span ref={probe} hidden /></>;
  return <canvas ref={canvas} width={W * ratio} height={H * ratio} aria-hidden="true" />;
}
