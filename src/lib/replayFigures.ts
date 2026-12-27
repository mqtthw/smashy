// The replay player's characters (round 1040): every animation of every character, as outlines made from the game's
// own models by tools/melee-disc/build-replay.mjs and served from /outlines/melee/replay/ (left out of the public
// open-source copy, where loading gives null and the player draws plain markers). A replay records, each frame, the
// action state a character is in (Slippi's actionStateId) and how far into it they are; `map` turns the state into
// an animation, whose frames are outlines stored like the trainers' (lib/outlines.ts), so the same drawing code works.
import { mirrorState, type Outlines, type Sprites } from "./outlines";

/**
 * The figures file for each internal character number, as Slippi records it in each frame. Nana (11) plays Popo's
 * animations in the same states with a model of the same shape, so she uses his file.
 */
export const REPLAY_CHARACTERS = [
  "mario", "fox", "captain-falcon", "donkey-kong", "kirby", "bowser", "link", "sheik", "ness", "peach", "popo", "popo", "pikachu",
  "samus", "yoshi", "jigglypuff", "mewtwo", "luigi", "marth", "zelda", "young-link", "dr-mario", "falco", "pichu", "game-and-watch",
  "ganondorf", "roy",
] as const;

/** A character's figures: `states` and `lines` by animation name, and per action state the animation's name (or null). */
/** One frame's hitboxes: [x, y, radius, hit, and where it was last frame when swept], game units from the position. */
export type HitFrame = [number, number[][]];
export type ReplayFigures = Outlines & {
  names: (string | null)[];
  /** Each action's hitboxes by animation (round 1093). */
  hits?: Record<string, HitFrame[]>;
  /** Round 1140: by the thrower's internal character number, per state, the animation a thrown character plays. */
  thrown?: Record<number, Record<number, string>>;
};

/**
 * Reads a figures file (see build-replay.mjs for the layout): a u32 header length, a JSON header, then per animation
 * and frame the loops and the lines, each a point count, the first point as two i16 and the steps as two i8 (or -128
 * and two i16 for a big step). Stored as the trainers' outlines are: first point whole, then steps.
 */
export function decodeFigures(buf: ArrayBuffer): ReplayFigures {
  const view = new DataView(buf);
  const headLen = view.getUint32(0, true);
  // `sprites` (round 1042): the painted frames, in sheets in the character's folder (see lib/outlines.ts paintFigure).
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, headLen))) as { unit: number; names: string[]; frames: number[]; map: number[]; thrown?: Record<string, Record<string, number>>; sprites?: Sprites; hits?: Record<string, HitFrame[]> };
  let p = 4 + headLen;
  const run = () => {
    const n = view.getUint16(p, true);
    p += 2;
    const out = [view.getInt16(p, true), view.getInt16(p + 2, true)];
    p += 4;
    for (let k = 1; k < n; k++) {
      const dx = view.getInt8(p);
      if (dx === -128) {
        out.push(view.getInt16(p + 1, true), view.getInt16(p + 3, true));
        p += 5;
      } else {
        out.push(dx, view.getInt8(p + 1));
        p += 2;
      }
    }
    return out;
  };
  const list = (): number[][] => {
    const n = view.getUint8(p);
    p += 1;
    return Array.from({ length: n }, run);
  };
  const states: Record<string, number[][][]> = {};
  const lines: Record<string, number[][][]> = {};
  head.names.forEach((name, i) => {
    states[name] = [];
    lines[name] = [];
    for (let f = 0; f < head.frames[i]; f++) {
      states[name].push(list());
      lines[name].push(list());
    }
  });
  const thrown: Record<number, Record<number, string>> = {};
  for (const [by, m] of Object.entries(head.thrown ?? {})) thrown[Number(by)] = Object.fromEntries(Object.entries(m).map(([st, i]) => [Number(st), head.names[i]]));
  return { unit: head.unit, states, lines, names: head.map.map((i) => (i >= 0 ? head.names[i] : null)), ...(head.thrown ? { thrown } : {}), ...(head.sprites ? { sprites: head.sprites } : {}), ...(head.hits ? { hits: head.hits } : {}) };
}

const files = new Map<string, Promise<ReplayFigures | null>>();
/** A character's figures (fetched once a page), or null when they aren't there (the public copy, or offline). */
export function loadFigures(who: string): Promise<ReplayFigures | null> {
  if (!files.has(who)) {
    files.set(
      who,
      fetch(`/outlines/melee/replay/${who}.bin`)
        .then(async (r) => {
          if (!r.ok || !r.body) return null;
          const raw = new Uint8Array(await r.arrayBuffer());
          // Stored gzipped; a server may already have unpacked it.
          const packed = raw[0] === 0x1f && raw[1] === 0x8b;
          const buf = packed ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : raw.buffer;
          // The sheets load as each move is first shown (lib/outlines.ts), from next to this file.
          return { ...decodeFigures(buf), base: "/outlines/melee/replay/" };
        })
        .catch(() => null),
    );
  }
  return files.get(who)!;
}

/** A pick: the animation and its frame (1 = its first), and, when the game draws the pose half way between that
 *  frame and the next (round 1140), `half`: which of the animation's in-between pictures ("<anim>~") that is. */
export type FigurePick = { anim: string; frame: number; half?: number };

/**
 * Which animation and frame (1 = its first) to draw for an action state, or null when the state shows nothing. Holding
 * a shield (state 179) is drawn by its tilt instead of the counter (round 1053): "Guard"'s frame is the tilt in degrees
 * plus 10; barely tilted, it's the pose the shield goes up into (GuardOn's last frame), as the game blends toward rest.
 * Round 1140: a thrown character plays the thrower's animation (`by`: the thrower's internal number), and where the
 * game plays an animation at another speed the counter lands between frames: the pose is drawn from the nearest half
 * frame (a counter c shows the animation at c + 1, as at whole frames).
 */
export function figureFrame(f: ReplayFigures | null, state: number, counter: number, tilt?: ShieldTilt | null, by?: number | null): FigurePick | null {
  if (!f) return null;
  const thrownAnim = f.thrown && isThrownState(f, state) ? f.thrown[by === 11 ? 10 : (by ?? -1)]?.[state] : undefined;
  const anim = thrownAnim ?? (f.thrown && isThrownState(f, state) ? null : f.names[state]);
  if (!anim) return null;
  const n = f.states[anim]?.length ?? 0;
  if (!n) return null;
  if (state === 179 && tilt) {
    if (tilt.mag >= 0.5) return { anim, frame: Math.max(1, Math.min(n, Math.round(tilt.deg) + 10)) };
    const on = f.names[178];
    const m = on ? (f.states[on]?.length ?? 0) : 0;
    if (on && m) return { anim: on, frame: m };
  }
  // The counter is how far into the animation they are (it can run past a held last frame, or a long hold kept short).
  const c = Math.max(0, counter);
  if (Number.isInteger(c)) return { anim, frame: Math.min(n, c + 1) };
  const t = Math.round((c + 1) * 2) / 2;
  const whole = Math.max(1, Math.min(n, Math.floor(t)));
  const halves = f.sprites?.frames[`${anim}~`];
  if (t % 1 && halves && t < n && halves[whole - 1]) return { anim, frame: whole, half: whole - 1 };
  return { anim, frame: Math.max(1, Math.min(n, Math.round(t))) };
}

const thrownStates = new WeakMap<object, Set<number>>();
/** Whether a state is one a thrown character plays the thrower's animation in (round 1140). */
function isThrownState(f: ReplayFigures, state: number): boolean {
  let set = thrownStates.get(f.thrown!);
  if (!set) {
    set = new Set(Object.values(f.thrown!).flatMap((m) => Object.keys(m).map(Number)));
    thrownStates.set(f.thrown!, set);
  }
  return set.has(state);
}

/** What a track needs for its figure to be picked (lib/replayWatch.ts Track). */
type PickTrack = { kind: ArrayLike<number>; state: ArrayLike<number>; counter: ArrayLike<number>; present: ArrayLike<number>; x: ArrayLike<number>; y: ArrayLike<number>; jx: ArrayLike<number>; jy: ArrayLike<number>; facing: ArrayLike<number> };

/** Who holds a thrown character on a frame (round 1140): the nearest other character there, by internal number. */
export function throwerOf(tracks: readonly PickTrack[], tr: PickTrack, frame: number): number | null {
  let best: number | null = null;
  let near = Infinity;
  for (const o of tracks) {
    if (o === tr || !o.present[frame]) continue;
    const d = Math.hypot(o.x[frame] - tr.x[frame], o.y[frame] - tr.y[frame]);
    if (d < near) {
      near = d;
      best = o.kind[frame];
    }
  }
  return best;
}

/**
 * The figure to draw for a track on a frame (round 1140), as the replay player draws it: the shield's tilt, the
 * thrower's animation when thrown, and where a state starts no animation of its own (the game leaves the last one
 * showing: ftCo_SM_None), the pose they were last drawn in, up to five seconds back. `figs`: each internal number's
 * figures, for the frames looked back on (Zelda and Sheik switch).
 */
export function figurePick(f: ReplayFigures | null, tracks: readonly PickTrack[], tr: PickTrack, frame: number, figs?: (kind: number) => ReplayFigures | null): FigurePick | null {
  const at = (g: ReplayFigures | null, i: number) => {
    const st = tr.state[i];
    const tilt = st === 179 ? shieldTilt(tr.jx, tr.jy, tr.facing, tr.state, i) : null;
    return figureFrame(g, st, tr.counter[i], tilt, isThrownLike(g, st) ? throwerOf(tracks, tr, i) : null);
  };
  const now = at(f, frame);
  if (now || !f) return now;
  for (let i = frame - 1; i >= 0 && frame - i <= 300 && tr.present[i]; i--) {
    if (tr.kind[i] !== tr.kind[frame]) break;
    const back = at(figs ? figs(tr.kind[i]) : f, i);
    if (back) return { anim: back.anim, frame: back.frame };
  }
  return null;
}
const isThrownLike = (f: ReplayFigures | null, state: number) => !!f?.thrown && isThrownState(f, state);

const needs = new WeakMap<object, Map<ReplayFigures, Set<number>>>();
/**
 * The painted sheets (by number) a replay shows of a character's figures (round 1140: downloaded from the start, and
 * the player waits for all of them, so nothing is drawn from the outline mid-replay), in-between frames included.
 */
export function replaySheets(tracks: readonly PickTrack[], f: ReplayFigures, kind: number): Set<number> {
  let byFig = needs.get(tracks);
  if (!byFig) needs.set(tracks, (byFig = new Map()));
  const known = byFig.get(f);
  if (known) return known;
  // In the order they're first shown (a Set keeps the order things went in), so they start loading in that order.
  const need = new Set<number>();
  const frames = f.sprites?.frames;
  const length = Math.max(0, ...tracks.map((t) => t.kind.length));
  if (frames) {
    for (let i = 0; i < length; i++) {
      for (const tr of tracks) {
        if (!tr.present[i] || tr.kind[i] !== kind) continue;
        const pick = figurePick(f, tracks, tr, i);
        if (!pick) continue;
        const left = tr.facing[i] < 0;
        const at = frames[mirrorState(f, pick.anim, left)]?.[pick.frame - 1];
        if (at) need.add(at[0]);
        const half = pick.half !== undefined ? frames[mirrorState(f, `${pick.anim}~`, left)]?.[pick.half] : 0;
        if (half) need.add(half[0]);
      }
    }
  }
  byFig.set(f, need);
  return need;
}

/** The shield's states: GuardOn, Guard, GuardOff, GuardDamage, GuardReflect. */
export const GUARD_STATES: ReadonlySet<number> = new Set([178, 179, 180, 181, 182]);
/** The states the game tilts a shield in (ftCo_Guard.c calls ftCo_80091E78 from them): all but GuardOff. */
const TILTING: ReadonlySet<number> = new Set([178, 179, 181, 182]);

/** How a shield is tilted: toward `deg` (0 forward, 90 up, as the character faces) by `mag` (0 none, 1 all the way). */
export type ShieldTilt = { deg: number; mag: number };

/**
 * A shield's tilt on a frame, as the game works it out (round 1053, ftCo_Guard.c ftCo_80091BC4): from the frame the
 * shield goes up (angle 0, no tilt) each frame moves the angle and the amount halfway (PlCo.dat's 0.5) toward the stick
 * (its angle with forward as 0; how far it's pushed, at most 1). Sticks in hundredths, as the replay keeps them.
 */
export function shieldTilt(jx: ArrayLike<number>, jy: ArrayLike<number>, facing: ArrayLike<number>, state: ArrayLike<number>, frame: number): ShieldTilt | null {
  if (!TILTING.has(state[frame])) return null;
  let start = frame;
  while (start > 0 && frame - start < 900 && TILTING.has(state[start - 1])) start--;
  let deg = 0;
  let mag = 0;
  for (let i = start; i <= frame; i++) {
    const x = (jx[i] / 100) * (facing[i] < 0 ? -1 : 1);
    const y = jy[i] / 100;
    let stick = (Math.atan2(y, x) * 180) / Math.PI;
    if (stick < 0) stick += 360;
    stick = Math.min(359, stick);
    let delta = stick - deg;
    if (delta > 180) delta -= 360;
    else if (delta < -180) delta += 360;
    deg = deg + delta * 0.5;
    if (deg > 360) deg -= 360;
    else if (deg < 0) deg += 360;
    mag += 0.5 * (Math.min(1, Math.hypot(x, y)) - mag);
  }
  return { deg, mag };
}

/**
 * How far a tilted shield moves (game units: forward and back, up and down, at a full tilt), by internal character
 * number: the shield bone's reach through each character's "Guard" animation (round 1053, read from the disc with
 * the character's model scale). Link's and Young Link's shield bones aren't moved by it (their bubble stays put);
 * Kirby's shield bone isn't in his model, so he has the middle of the others; Yoshi's egg doesn't tilt.
 */
const SHIELD_REACH: [number, number][] = [
  [3.03, 4.01], [3.84, 5.76], [1.94, 3.06], [1.87, 4], [2.5, 3.5], [4.64, 3.3], [0, 0], [2.1, 2.8], [2.5, 3.65], [2.71, 4.42],
  [3.17, 4.2], [3.17, 4.2], [3.37, 3.59], [1.76, 2.77], [0, 0], [3.73, 2.87], [1.82, 3], [3.44, 4.56], [2.49, 3.07], [2.97, 4.85],
  [0, 0], [3.03, 4.01], [4.4, 6.6], [1.87, 1.99], [1.78, 1.68], [2.16, 3.4], [2.34, 2.88],
];

/** Where a tilted shield's middle moves (game units, x as the character faces, y up). */
export function shieldShift(kind: number, tilt: ShieldTilt | null): [number, number] {
  if (!tilt) return [0, 0];
  const [fx, uy] = SHIELD_REACH[kind] ?? [0, 0];
  const a = (tilt.deg * Math.PI) / 180;
  return [Math.cos(a) * fx * tilt.mag, Math.sin(a) * uy * tilt.mag];
}

/** Each character's shield size (common attributes +0x90 in Pl??.dat), by internal character number. */
const SHIELD_SIZE = [10.75, 14.375, 15, 17.5, 14.7, 31.25, 11.625, 11.625, 13.75, 11.875, 10.75, 10.75, 12, 16.25, 6, 13.125, 16.25, 10.75, 11.75, 11.875, 11.625, 10.75, 12.5, 24.3, 10.75, 15, 11.75];
/**
 * How hard a shield is pressed (round 1049, ftCo_Guard.c): 1 for a full (digital) press, else the analog trigger past
 * the 0.3 dead zone (PlCo.dat's analog_shoulder_deadzone), 0 to 1. Light shield is 0: bigger and fainter.
 */
export const shieldPress = (trigger: number, digital: boolean) => (digital ? 1 : Math.max(0, Math.min(1, (trigger - 0.3) / 0.7)));

/**
 * How big a shield is drawn (game units, a radius) with `health` shield left (60 is full) and pressed `press` hard:
 * the game's own scale (ftCo_Guard.c, PlCo.dat's shared numbers): health / 60 times (1 - 0.5 x press), so a hard press
 * is half a light shield's size, of which 0.85 shrinks and 0.15 always stays, times the character's shield size.
 * Yoshi's egg never shrinks. The bubble model's own radius isn't read: 0.87 of the shield size is matched by eye
 * (a full-health hard shield, as drawn before round 1049).
 */
export function shieldRadius(kind: number, health: number, press = 1): number {
  const size = SHIELD_SIZE[kind] ?? 12;
  if (kind === 14) return size / 2;
  const n1 = Math.max(0, Math.min(1, health / 60)) * (press * (0.5 - 1) + 1);
  return (0.85 * n1 + 0.15) * size * 0.87;
}

/** How solid a shield looks, 0 to 1 (ftCo_Guard.c: the effect's alpha 64 + press x 191, of 255). */
export const shieldAlpha = (press: number) => (64 + press * 191) / 255;

/** The middle of a frame's outline (stored units, y down from the floor), for centring a shield on the body. */
export function figureMiddle(loops: number[][]): [number, number] | null {
  let [l, r, t, b] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const d of loops) {
    let x = 0;
    let y = 0;
    for (let k = 0; k < d.length; k += 2) {
      x = k ? x + d[k] : d[k];
      y = k ? y + d[k + 1] : d[k + 1];
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
    }
  }
  return l === Infinity ? null : [(l + r) / 2, (t + b) / 2];
}
