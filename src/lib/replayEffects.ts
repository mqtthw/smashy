// Move effects in the replay player (Fox, Falco, Captain Falcon, Ganondorf, Samus, Marth, Jigglypuff by round 1098), painted from Matthew's disc (round 1094, "Yes, from the disc"; plan in
// docs/replay-effects-plan.md; made by tools/melee-disc/build-replay-effects.mjs into public/outlines/melee/replay/
// effects/, kept out of the public copy). For now Fox's and Falco's up-B (Falco runs Fox's code and effects): the charge and the launch fire, model effects from his
// effect file put on the joint his own code puts them on, and painted per action state and frame as he's posed.

/** A character's effects by action state: the box they're painted in (game units from the position: left, right,
 * bottom, top), each frame's [x, y, w, h] in the sheet and [dx, dy] in the box, and `turn` when the effect turns with
 * the way the fighter moves. */
export type EffectFile = {
  unit: number;
  sheet: string;
  states: Record<string, { box: [number, number, number, number]; frames: [number, number, number, number, number, number][]; turn?: boolean }>;
};

/** Characters with effects, by the replay player's name for them. */
export const EFFECT_CHARACTERS = new Set(["fox", "falco", "captain-falcon", "ganondorf", "samus", "marth", "jigglypuff", "pikachu"]);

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
  if (!EFFECT_CHARACTERS.has(who) || typeof window === "undefined") return null;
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

/** Where a fighter is on the canvas, which way they face and move, and `s` canvas pixels a game unit. */
export type EffectPlace = { x: number; y: number; facing: number; vx: number; vy: number; s: number };

/**
 * The effect a fighter's action state shows, `counter` frames into it (looping when the move runs longer than its
 * frames), drawn around their position, mirrored for the way they face. One that turns with the fighter points its top
 * along the way they move (Fox's launch fire, as the game's efLib_Cb_SetRotYZ_FromFighter turns it).
 */
export function drawMoveEffect(ctx: CanvasRenderingContext2D, who: string, state: number, counter: number, at: EffectPlace): void {
  const got = effectsFor(who);
  if (!got?.img) return;
  const fx = got.file.states[state];
  if (!fx?.frames.length) return;
  const [x, y, w, h, dx, dy] = fx.frames[Math.max(0, Math.floor(counter)) % fx.frames.length];
  if (w <= 1 && h <= 1) return;
  const scale = at.s / got.file.unit; // canvas pixels a sheet pixel
  ctx.save();
  ctx.translate(at.x, at.y);
  if (fx.turn && Math.hypot(at.vx, at.vy) > 0.2) ctx.rotate(-(Math.atan2(at.vy, at.vx) - Math.PI / 2));
  ctx.scale(at.facing, 1);
  // Added as light, as the effects' own pixel settings add them (source alpha, destination one): fire brightens what's
  // behind it and its dark edges add nothing.
  ctx.globalCompositeOperation = "lighter";
  const [left, , , top] = fx.box;
  ctx.drawImage(got.img, x, y, w, h, (left * got.file.unit + dx) * scale, (-top * got.file.unit + dy) * scale, w * scale, h * scale);
  ctx.restore();
}
