// Melee's frame data (round 1689, Matthew: "We need everything that fightcore.gg has"): every move of all 26
// characters, read from the game's own files (NTSC 1.02) by tools/melee-disc/build-frame-data.mjs into
// src/lib/frameData/<character>.json. This file says what the letters in those files mean, and names the moves.
// Browser code may use it; it carries no data itself (frameDataFiles.ts reads that).
import type { MessageKey, Values } from "./i18n/base";

/** [number, damage, angle, knockback growth, set knockback, base knockback, element, who it hits: 0 both, 1 on the ground, 2 in the air]. */
export type HitBox = [id: number, damage: number, angle: number, growth: number, set: number, base: number, element: number, only: number];
/** Frames `a` to `b` a set of hitboxes is out. `x`: which hit it belongs to (each hit can connect again); `p`: [part, frame of the move that part starts]. */
export type HitWindow = { a: number; b: number; x0: HitBox[]; x?: number; p?: [number, number] };
export type FrameSection = "air" | "ground" | "special" | "grab" | "dodge" | "getup" | "ledge";
export type FrameMove = {
  k: string; // which move ("fair"; a special: "nb", "sb-hit")
  s: FrameSection;
  n?: string; // a special's name
  o?: string; // which version of it (frames.note.*)
  w?: "ground" | "air"; // only that version of it
  t?: number; // frames in all
  f?: number; // first frame something else can interrupt it (IASA)
  held?: 1; // the player holds it as long as they like
  q?: 1; // `t` is the quickest it can be
  h?: HitWindow[];
  th?: [damage: number, angle: number, growth: number, set: number, base: number, element: number, release: number]; // a throw
  v?: [from: number, to: number, soft: 0 | 1, part?: number, since?: number][]; // can't be hit: 1 intangible, 0 invincible
  l?: number; // landing lag
  ac?: [on: number, off: number]; // landing is ordinary before `on` and from `off`
  ph?: [frames: number, kind: "" | "gap" | "hold" | "min"][]; // its parts, when there are several
  pr?: { n: string; b: [number, number, number, number, number, number, number][]; v?: 1 }[]; // what it throws out
  pa?: number[]; // the frames that comes out
};
export type FrameStats = { weight: number; fall: number; fast: number; gravity: number; air: number; walk: number; run: number; dash: number; dashFrames: number; squat: number; jumps: number; traction: number; landing: number; wavedash: number; wallJump: boolean };
/** The order the numbers are listed in. */
export const STAT_ORDER = ["weight", "fall", "fast", "gravity", "air", "walk", "run", "dash", "dashFrames", "wavedash", "traction", "squat", "landing", "jumps", "wallJump"] as const satisfies readonly (keyof FrameStats)[];
/** Where the moving pictures are (build-frame-pictures.mjs): `p` each move's file, `c` its still in the shared sheet. */
export type FramePictures = { cells: number; sheet: string; size: [number, number]; p: Record<string, string>; c: Record<string, 0 | [x: number, y: number, w: number, h: number, left: number, top: number, hits?: [hit: number, x: number, y: number, r: number][]]> };

export const FRAME_SECTIONS: FrameSection[] = ["air", "ground", "special", "grab", "dodge", "getup", "ledge"];
/** The strip's and the boxes' colors, one a hit (the Arcade's: FrameQuiz.tsx, MoveReplay.tsx). */
export const HIT_COLORS = ["#ff5a4f", "#ffd447", "#5ad1ff", "#7dff9a", "#c58bff", "#ffa040"];
export const GRAB_COLOR = "#c58bff";
export const GRAB_ELEMENT = 8;
/** The game's kinds of hit, by its own numbers. */
const ELEMENTS = ["normal", "fire", "electric", "slash", "coin", "ice", "nap", "sleep", "grab", "bury", "cape", "inert", "disable", "dark", "screw", "flower", "lead"] as const;
export const elementKey = (n: number) => `frames.el.${ELEMENTS[n] ?? "normal"}` as MessageKey;

type T = (key: MessageKey, values?: Values) => string;
/** What a move is called: "Forward air", or "Dancing Blade (2nd hit, up)". Special moves keep their official names. */
export function moveName(t: T, m: Pick<FrameMove, "k" | "n" | "o" | "w">): string {
  if (!m.n) return t(`frames.m.${m.k}` as MessageKey);
  const more = [m.o && t(`frames.note.${m.o}` as MessageKey), m.w === "air" && t("frames.inAir")].filter(Boolean).join(", ");
  return more ? `${m.n} (${more})` : m.n;
}

/** A move's address: "getupAttackUp" is /frame-data/fox/getup-attack-up. */
export const moveSlug = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
export const moveHref = (who: string, key: string) => `/frame-data/${who}/${moveSlug(key)}`;

/** The first and last frame it can hit, over all its hits. */
export const activeFrames = (m: FrameMove): [number, number] | null => (m.h?.length ? [m.h[0].a, Math.max(...m.h.map((w) => w.b))] : null);
/** "4-7, 12-15": each separate stretch of frames with a hitbox out, neighbors joined. */
export function hitSpans(m: FrameMove): [number, number][] {
  const out: [number, number][] = [];
  for (const w of m.h ?? []) {
    const last = out.at(-1);
    if (last && w.a <= last[1] + 1 && (w.x ?? 0) === (m.h!.find((v) => v.a === last[0])?.x ?? 0)) last[1] = Math.max(last[1], w.b);
    else out.push([w.a, w.b]);
  }
  return out;
}
export const spanText = ([a, b]: readonly [number, number]) => (a === b ? `${a}` : `${a}–${b}`);
/** Every damage number it can deal: "9–13", or "12". A grab deals none. */
export function damageText(m: FrameMove): string | null {
  const all = [...(m.h ?? []).flatMap((w) => w.x0.filter((b) => b[6] !== GRAB_ELEMENT).map((b) => b[1])), ...(m.th ? [m.th[0]] : []), ...(m.pr ?? []).filter((p) => !p.v).flatMap((p) => p.b.map((b) => b[1]))].filter((d) => d > 0);
  if (!all.length) return null;
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  return lo === hi ? `${lo}%` : `${lo}–${hi}%`;
}
export const isGrab = (m: FrameMove) => !!m.h?.length && m.h.every((w) => w.x0.every((b) => b[6] === GRAB_ELEMENT));

/** The strip under a move: runs of frames, each [frames, kind], kind a hit's number, "wait" before the first hit, "gap" between, "end" after, "free" once it can be interrupted. */
export type StripRun = { n: number; from: number; kind: "wait" | "gap" | "end" | "free" | "hit"; hit?: number; safe?: boolean };
export function strip(m: FrameMove): StripRun[] {
  const total = m.t ?? (m.ph ?? []).reduce((sum, [n]) => sum + n, 0);
  if (!total) return [];
  const first = m.h?.[0]?.a ?? Infinity;
  const last = Math.max(0, ...(m.h ?? []).map((w) => w.b));
  const out: StripRun[] = [];
  for (let f = 1; f <= total; f++) {
    const w = m.h?.find((v) => f >= v.a && f <= v.b);
    const kind = w ? "hit" : m.f && f >= m.f ? "free" : f < first ? (m.h?.length ? "wait" : "end") : f < last ? "gap" : "end";
    const hit = w ? (w.x ?? 0) : undefined;
    const safe = !!m.v?.some(([a, b]) => f >= a && f <= b);
    const was = out.at(-1);
    if (was && was.kind === kind && was.hit === hit && !!was.safe === safe) was.n++;
    else out.push({ n: 1, from: f, kind, ...(hit !== undefined ? { hit } : {}), ...(safe ? { safe } : {}) });
  }
  return out;
}

/** The different hits a move can knock someone back with (boxes that hit the same count once), each with a short name for its button. */
export function knockHits(t: T, m: FrameMove): { name: string; at: string; damage: number; angle: number; growth: number; set: number; base: number }[] {
  const out: { name: string; at: string; damage: number; angle: number; growth: number; set: number; base: number }[] = [];
  const seen = new Set<string>();
  const add = (label: string, [, damage, angle, growth, set, base, element]: readonly number[]) => {
    const id = [damage, angle, growth, set, base].join();
    if (element === GRAB_ELEMENT || !(damage > 0) || (!growth && !base) || seen.has(id)) return;
    seen.add(id);
    out.push({ name: `${label} · ${damage}%`, at: label, damage, angle, growth, set, base });
  };
  for (const w of m.h ?? []) for (const b of w.x0) add(`${spanText([w.a, w.b])} · ${t("frames.box")} ${b[0]}`, b);
  for (const p of m.pr ?? []) if (!p.v) for (const b of p.b) add(p.n, b);
  // Two alike in name (a projectile's strong and weak part): numbered.
  const names = new Map<string, number>();
  for (const h of out) {
    const n = (names.get(h.name) ?? 0) + 1;
    names.set(h.name, n);
    if (n > 1) h.name += ` (${n})`;
  }
  return out;
}
/** The color a window's boxes are drawn in. */
export const findHitColor = (m: FrameMove, w: HitWindow) => (isGrab(m) ? GRAB_COLOR : HIT_COLORS[(w.x ?? 0) % HIT_COLORS.length]);
