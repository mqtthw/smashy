// Move effects in the replay player (Fox, Falco, Captain Falcon, Ganondorf, Samus, Marth, Jigglypuff by round 1098), painted from Matthew's disc (round 1094, "Yes, from the disc"; plan in
// docs/replay-effects-plan.md; made by tools/melee-disc/build-replay-effects.mjs into public/outlines/melee/replay/
// effects/, kept out of the public copy). For now Fox's and Falco's up-B (Falco runs Fox's code and effects): the charge and the launch fire, model effects from his
// effect file put on the joint his own code puts them on, and painted per action state and frame as he's posed.
import { missed } from "./drawMisses";

/** A character's effects by action state: the box they're painted in (game units from the position: left, right,
 * bottom, top), each frame's [x, y, w, h] in the sheet and [dx, dy] in the box, and `turn` when the effect turns with
 * the way the fighter moves: it's painted flying straight ahead, and it and the fighter are turned about `pivot`
 * (game units from the position: ahead, up). */
export type EffectFile = {
  unit: number;
  sheet: string;
  states: Record<string, { box: [number, number, number, number]; frames: [number, number, number, number, number, number][]; turn?: boolean; pivot?: [number, number] }>;
};

/** Characters with effects, by the replay player's name for them. */
export const EFFECT_CHARACTERS = new Set(["fox", "falco", "captain-falcon", "ganondorf", "samus", "marth", "jigglypuff", "pikachu", "sheik", "peach"]);

type Loaded = { file: EffectFile; img: HTMLImageElement | null };
const files = new Map<string, Loaded | "loading" | "failed">();
const listeners = new Set<() => void>();
/** Call `f` when a character's effects arrive (to draw again). */
export function onReplayEffects(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** A character's effects, loading them the first time; null until they're here (or when it has none). */
export function effectsFor(who: string): Loaded | null {
  if (!(EFFECT_CHARACTERS.has(who) || who === "hits") || typeof window === "undefined") return null;
  const got = files.get(who);
  if (got === undefined) {
    files.set(who, "loading");
    fetch(`/outlines/melee/replay/effects/${who}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<EffectFile>) : Promise.reject(new Error(who))))
      .then((file) => {
        const entry: Loaded = { file, img: null };
        files.set(who, entry);
        const img = new Image();
        img.onload = () => {
          entry.img = img;
          listeners.forEach((f) => f());
        };
        img.src = file.sheet;
      })
      .catch(() => files.set(who, "failed"));
    return null;
  }
  return typeof got === "string" ? null : got;
}

/** Whether `who`'s effects are still on their way (the file asked for, it or its sheet not here yet). */
function effectsLoading(who: string): boolean {
  const got = files.get(who);
  return got === "loading" || (typeof got === "object" && !got.img);
}

/** Where a fighter is on the canvas, which way they face and move, and `s` canvas pixels a game unit. */
export type EffectPlace = { x: number; y: number; facing: number; vx: number; vy: number; s: number };

/**
 * The angle a fighter flies at, as Fox's up-B keeps it (ftfoxspecialhi.c: atan2 of the speed up and the speed the way
 * he faces): 0 straight ahead, a quarter turn straight up, whichever way he faces.
 */
export function flightAngle(facing: number, vx: number, vy: number): number {
  return Math.atan2(vy, vx * (facing < 0 ? -1 : 1));
}

/**
 * How a fighter in a move that turns with their flight is turned (round 1131: Fox's and Falco's up-B once launched;
 * the game turns the body, ftFox_SpecialHi_RotateModel, and the fire, efLib_Cb_SetRotYZ_FromFighter, by the same
 * angle): the place they turn about (game units from the position: ahead, up) and the angle, anticlockwise for one
 * facing right. Null for any other move, while the effects aren't here, or when they're hardly moving.
 */
export function moveTurn(who: string, state: number, facing: number, vx: number, vy: number): { pivot: [number, number]; angle: number } | null {
  const fx = effectsFor(who)?.file.states[state];
  if (!fx?.turn || Math.hypot(vx, vy) <= 0.2) return null;
  return { pivot: fx.pivot ?? [0, 0], angle: flightAngle(facing, vx, vy) };
}

/**
 * Effects drawn at part strength, by character and action state (Matthew, 2026-12-02: "Yes, tone it down"). The up-B's
 * charge fire wraps the whole body, and added at full strength over a light stage it's a white patch with no fighter
 * in it; in the game the stage behind is darker. Smashy's choice, not the game's number.
 */
const CHARGE = { 353: 0.4, 354: 0.4 };
const SOFT: Record<string, Record<number, number>> = { fox: CHARGE, falco: CHARGE };
/** How strongly a character's effect in this action state is drawn: 1 unless it's toned down. */
export function effectStrength(who: string, state: number): number {
  return SOFT[who]?.[state] ?? 1;
}

/**
 * The effect a fighter's action state shows, `counter` frames into it (looping when the move runs longer than its
 * frames), drawn around their position, mirrored for the way they face. One that turns with the fighter is painted
 * flying straight ahead and turned with them (moveTurn).
 */
export function drawMoveEffect(ctx: CanvasRenderingContext2D, who: string, state: number, counter: number, at: EffectPlace): void {
  const got = effectsFor(who);
  if (!got?.img) {
    if (effectsLoading(who)) missed();
    return;
  }
  const fx = got.file.states[state];
  if (!fx?.frames.length) return;
  const [x, y, w, h, dx, dy] = fx.frames[Math.max(0, Math.floor(counter)) % fx.frames.length];
  if (w <= 1 && h <= 1) return;
  const scale = at.s / got.file.unit; // canvas pixels a sheet pixel
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(at.facing < 0 ? -1 : 1, 1);
  const turn = moveTurn(who, state, at.facing, at.vx, at.vy);
  if (turn) {
    ctx.translate(turn.pivot[0] * at.s, -turn.pivot[1] * at.s);
    ctx.rotate(-turn.angle);
    ctx.translate(-turn.pivot[0] * at.s, turn.pivot[1] * at.s);
  }
  const [left, , , top] = fx.box;
  // Added as light, as the effects' own pixel settings add them (source alpha, destination one): fire brightens what's
  // behind it and its dark parts add nothing (laid over instead, the launch fire's dark ball shows as a grey ball).
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = effectStrength(who, state);
  ctx.drawImage(got.img, x, y, w, h, (left * got.file.unit + dx) * scale, (-top * got.file.unit + dy) * scale, w * scale, h * scale);
  ctx.restore();
}

/**
 * A hit spark from the disc (round 1112; ft/ftcoll.c spawnHitEffect, ef/efasync.c 0x3E8 and 0x3F3): "normal" is the
 * common table's effect 10 ("rare", one hit in 8, its 9), drawn at `scale` (0.04 x damage + 0.3, kept 0.3 to 1.5, as the game sizes it);
 * "strong" is generator 0xB's particles (a hit with knockback 180 or more). `age` frames after the hit, centred at
 * (x, y), added as light. False until the pictures are here (or once the spark is over), so the caller can do without.
 */
export function drawHitEffect(ctx: CanvasRenderingContext2D, name: "normal" | "rare" | "strong" | "fire" | "electric" | "slash", age: number, at: { x: number; y: number; s: number; scale: number }): boolean {
  const got = effectsFor("hits");
  if (!got?.img) {
    if (effectsLoading("hits")) missed();
    return false;
  }
  const fx = got.file.states[name];
  if (!fx?.frames.length) return false;
  const k = Math.floor(age);
  if (k < 0 || k >= fx.frames.length) return true; // over: nothing to draw, and nothing to stand in for
  const [x, y, w, h, dx, dy] = fx.frames[k];
  if (w <= 1 && h <= 1) return true;
  const scale = (at.s * at.scale) / got.file.unit;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.globalCompositeOperation = "lighter";
  const [left, , , top] = fx.box;
  ctx.drawImage(got.img, x, y, w, h, (left * got.file.unit + dx) * scale, (-top * got.file.unit + dy) * scale, w * scale, h * scale);
  ctx.restore();
  return true;
}
