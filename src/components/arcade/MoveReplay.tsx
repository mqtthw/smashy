"use client";
// The move itself, as the game plays it, shown once a Melee question of Guess the move or Which is faster? is answered
// (round 1027, Matthew: "include an accurate visual from the game after selection"): each character's outline on
// every frame of the move with every hitbox out on that frame, read from the game (NTSC 1.02) by
// tools/melee-disc/build-moveviews.mjs into /outlines/melee/moves/<who>.json. Each separate hit has the frame strip's
// colour; a grab's boxes are purple. Played at half speed on a loop, or one frame at a time with the slider. Several
// moves (Which is faster?) play side by side on the same clock, from their frame 1, so the one whose hitbox shows up
// first is the faster. Where the files aren't there (the public copy), nothing is shown.
// Project+ moves too (round 1194, Matthew: "Move pictures"): `game: "pplus"` reads /outlines/pplus/moves/<who>.json,
// made by tools/pplus/build-moveviews.mjs from the mod's own models, animations and scripts: an outline (no painted
// picture) and each hitbox as a ball where it is on that frame.
// `hitsOnly` (round 1162, Guess the move's "Hitboxes only", docs/arcade-games-plan.md game 7): the question itself,
// so only the hitboxes play: no character, no floor (which would tell an aerial from a ground move) and no name.
import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import type { MoveData, MoveKey } from "@/lib/meleeMoves.data";
import { gameFile } from "@/lib/gameFiles";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { fetchOutlines, outlinePath, paintFigure, type Outlines } from "@/lib/outlines";
import { sharpen } from "@/lib/sharpCanvas";

// The frame strip's colours, one a hit (FrameQuiz.tsx), so a hitbox here and its frames there match.
const HIT_COLORS = ["#ff5a4f", "#ffd447", "#5ad1ff", "#7dff9a", "#c58bff", "#ffa040"];
const GRAB = "#c58bff";
export const MOVE_STATES: Record<MoveKey, string> = { jab: "Attack11", dashAttack: "AttackDash", ftilt: "AttackS3S", utilt: "AttackHi3", dtilt: "AttackLw3", fsmash: "AttackS4", usmash: "AttackHi4", dsmash: "AttackLw4", nair: "AttackAirN", fair: "AttackAirF", bair: "AttackAirB", uair: "AttackAirHi", dair: "AttackAirLw", grab: "Catch", dashGrab: "CatchDash" };

/** One character's moves file: outlines by state, and each move's hitboxes ([frame, [[x, y, radius, hit]...]], game units, y up). */
// Each box: [x, y, radius, hit] and, from its second frame on, [..., x, y] where it was last frame (round 1035).
export type MoveFile = Outlines & { hits: Partial<Record<MoveKey, [number, number[][]][]>> };
const files = new Map<string, Promise<MoveFile | null>>();
export type ReplayGame = "melee" | "pplus";
export function loadMoves(who: string, game: ReplayGame = "melee"): Promise<MoveFile | null> {
  const key = `${game}:${who}`;
  if (!files.has(key)) files.set(key, fetchOutlines(gameFile(`${game === "pplus" ? "pplus/" : ""}moves/${who}.json`)) as Promise<MoveFile | null>);
  return files.get(key)!;
}

export type ReplayMove = { who: string; move: MoveKey; data: MoveData; label?: string; game?: ReplayGame };
const cacheKey = (m: ReplayMove) => `moves:${m.game ?? "melee"}:${m.who}`;
const W = 320;
const H = 240;
const PAD = 14;

/** The box around every frame's outline and hitboxes, in game units (x across, y up). */
function bounds(f: MoveFile, m: ReplayMove) {
  let x0 = -6, x1 = 6, y0 = 0, y1 = 12;
  for (const frame of f.states[MOVE_STATES[m.move]] ?? []) {
    for (const d of frame) {
      let x = 0, y = 0;
      for (let k = 0; k < d.length; k += 2) {
        x = k ? x + d[k] : d[k];
        y = k ? y + d[k + 1] : d[k + 1];
        x0 = Math.min(x0, x / f.unit);
        x1 = Math.max(x1, x / f.unit);
        y0 = Math.min(y0, -y / f.unit);
        y1 = Math.max(y1, -y / f.unit);
      }
    }
  }
  for (const [, boxes] of f.hits[m.move] ?? []) for (const [x, y, r] of boxes) {
    x0 = Math.min(x0, x - r);
    x1 = Math.max(x1, x + r);
    y0 = Math.min(y0, y - r);
    y1 = Math.max(y1, y + r);
  }
  return { x0, x1, y0, y1 };
}

/** Pixels a game unit for a move to fill the picture. */
const fit = (b: ReturnType<typeof bounds>) => Math.min((W - PAD * 2) / (b.x1 - b.x0), (H - PAD * 2) / (b.y1 - b.y0));

/** One move's picture; `k`: pixels a game unit, the same for moves shown side by side so their sizes compare. */
function Picture({ m, file, frame, k, hitsOnly }: { m: ReplayMove; file: MoveFile; frame: number; k: number; hitsOnly: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useMemo(() => bounds(file, m), [file, m]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const ox = (W - (box.x1 - box.x0) * k) / 2 - box.x0 * k;
    const oy = (H + (box.y1 - box.y0) * k) / 2 + box.y0 * k; // where y = 0 (the feet) is drawn
    sharpen(ctx, W, H);
    ctx.clearRect(0, 0, W, H);
    // The floor under a move done standing; an aerial is in the air.
    if (!hitsOnly && !MOVE_STATES[m.move].startsWith("AttackAir")) {
      ctx.fillStyle = "rgba(190,200,255,0.35)";
      ctx.fillRect(0, oy, W, 2);
    }
    const state = MOVE_STATES[m.move];
    const shown = Math.min(frame, file.states[state]?.length ?? 1);
    const path = outlinePath(file, cacheKey(m), state, shown, k / file.unit);
    if (path && !hitsOnly) {
      ctx.save();
      ctx.translate(ox, oy);
      // Round 1041: painted from the game; faded once the move is over.
      paintFigure(ctx, file, cacheKey(m), state, shown, k / file.unit, frame > m.data.total ? "rgba(232,236,255,0.55)" : "#e8ecff");
      ctx.restore();
    }
    const boxes = file.hits[m.move]?.find(([f]) => f === frame)?.[1] ?? [];
    const grab = m.move === "grab" || m.move === "dashGrab";
    // As the game tests them (round 1035, ftcoll.c): on the frame a hitbox is made, a ball; after that a capsule
    // from where it was last frame to where it is now, so a fast swing covers everything in between.
    for (const [x, y, r, hit, px, py] of boxes) {
      const color = grab ? GRAB : HIT_COLORS[hit % HIT_COLORS.length];
      const R = Math.max(2, r * k);
      const [cx, cy] = [ox + x * k, oy - y * k];
      ctx.beginPath();
      if (px === undefined || py === undefined) ctx.arc(cx, cy, R, 0, Math.PI * 2);
      else {
        const [bx, by] = [ox + px * k, oy - py * k];
        const a = Math.atan2(cy - by, cx - bx);
        ctx.arc(cx, cy, R, a - Math.PI / 2, a + Math.PI / 2);
        ctx.arc(bx, by, R, a + Math.PI / 2, a + (Math.PI * 3) / 2);
        ctx.closePath();
      }
      ctx.fillStyle = `${color}66`;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }, [box, file, frame, m, k, hitsOnly]);
  return <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />;
}

export default function MoveReplay({ moves, hitsOnly = false }: { moves: ReplayMove[]; hitsOnly?: boolean }) {
  const t = useT();
  const [files, setFiles] = useState<{ key: string; f: (MoveFile | null)[] } | null>(null);
  const key = moves.map((m) => `${m.game ?? "melee"}:${m.who}`).join("|");
  const pplus = moves.every((m) => m.game === "pplus");
  useEffect(() => {
    let live = true;
    Promise.all(key.split("|").map((k) => loadMoves(k.slice(k.indexOf(":") + 1), k.startsWith("pplus:") ? "pplus" : "melee"))).then((f) => {
      if (live) setFiles({ key, f });
    });
    return () => {
      live = false;
    };
  }, [key]);
  // The last frame shown: the longest move until its character can act, and a short pause before it loops.
  const total = Math.max(...moves.map((m) => m.data.total));
  const [frame, setFrame] = useState(1);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = window.setInterval(() => setFrame((f) => (f >= total + 20 ? 1 : f + 1)), reduced ? 120 : 1000 / 30);
    return () => clearInterval(id);
  }, [playing, total]);
  if (!files || files.key !== key || files.f.some((f) => !f)) return null;
  const shown = Math.min(frame, total);
  // One scale for all: the smallest that fits each move (a small character looks small next to a big one).
  const k = Math.min(...moves.map((m, i) => fit(bounds(files.f[i]!, m))));
  return (
    <figure className="arcade-pop card flex flex-col gap-2 p-3">
      <div className={`mx-auto grid w-full gap-2 ${moves.length > 1 ? "max-w-xl grid-cols-2" : "max-w-sm grid-cols-1"}`}>
        {moves.map((m, i) => {
          const out = m.data.hits.some(([a]) => a <= shown);
          return (
            <div key={`${m.game ?? "melee"}-${m.who}-${m.move}`} className="flex min-w-0 flex-col gap-1">
              <div className="overflow-hidden rounded-[var(--radius-sm,0.5rem)] bg-[rgb(10_8_40/0.55)]">
                <Picture m={m} file={files.f[i]!} frame={shown} k={k} hitsOnly={hitsOnly} />
              </div>
              {m.label && !hitsOnly && (
                <p className="text-center text-meta font-semibold">
                  {m.label}
                  {out && <span className="ml-1 text-success">· {t("history.arcade.fq.frame", { n: m.data.start })}</span>}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setPlaying(!playing)} className="btn btn-sm btn-outline min-w-16" aria-pressed={!playing}>
          {playing ? t("history.arcade.fq.replay.pause") : t("history.arcade.fq.replay.play")}
        </button>
        <input
          type="range"
          min={1}
          max={total}
          value={shown}
          onChange={(e) => {
            setPlaying(false);
            setFrame(Number(e.target.value));
          }}
          aria-label={t("history.arcade.fq.replay.scrub")}
          className="min-w-0 flex-1 accent-[var(--tile,#ffd447)]"
        />
        <span className="w-24 text-right text-meta tabular-nums">{t("history.arcade.fq.replay.frame", { n: shown, total })}</span>
      </div>
      {!hitsOnly && !pplus && <DetailSwitch />}
      <figcaption className="text-meta text-muted">{t(hitsOnly ? (pplus ? "history.arcade.fq.replay.hitsCaptionPplus" : "history.arcade.fq.replay.hitsCaption") : pplus ? "history.arcade.fq.replay.captionPplus" : "history.arcade.fq.replay.caption")}</figcaption>
    </figure>
  );
}
