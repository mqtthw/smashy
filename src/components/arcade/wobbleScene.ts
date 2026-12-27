// Wobble's picture (round 1664, Matthew: "The art and characters needs to be accurate to melee"; it was invented robots
// in round 1663): Popo holds Fox on Final Destination and pummels, Nana tilts from the other side, every pose and
// hit spark read from Matthew's disc (lib/timingArt.ts).
//
// As in the game: a press starts Popo's pummel at once, and it hits 12 frames in; Nana does what he does 6 frames
// later, and her forward tilt hits on its 6th frame, so she lands 12 frames after her press too. A hit freezes both
// sides for damage / 3 + 3 frames, then Fox is thrown back into the hit-while-held animation; held, he stands where the
// game puts him, his middle on Popo's hand. Where Nana stands is Smashy's choice (she's brought there by the player).
import { hitlag } from "@/lib/diSurvival";
import { drawHitEffect } from "@/lib/replayEffects";
import { drawFd, drawFighter, figures, looped, onFrame, type TimingWho } from "@/lib/timingArt";
import { DAMAGE, FRAME, HOLD, type Hold } from "@/lib/wobble";

export const WOBBLE_FIGURES: readonly TimingWho[] = ["popo", "nana", "fox-held"];
/** Frames from a press to its hit, both climbers. */
export const LANDS = 11;
const NANA_LATE = 6;
export const POPO_COLOR = "#8f86ff";
export const NANA_COLOR = "#ff9ecb";
const FOX_COLOR = "#ffb347";
/** The hold breaking throws both back at 1 unit a frame (PlCo.dat), which each one's grip on the floor wears off: Fox 0.08, Popo 0.035. */
const slid = (frames: number, grip: number) => {
  const t = Math.max(0, Math.min(frames, 1 / grip));
  return t - (grip * t * t) / 2;
};

/** A move's frame `u` frames in, stopped `freeze` frames on frame `hit` once it has landed. */
const stopped = (u: number, hit: number, freeze: number) => (u < hit - 1 ? u + 1 : u < hit - 1 + freeze ? hit : u + 1 - freeze);

export type WobbleScene = {
  hits: Hold["hits"];
  now: number;
  /** When the opponent was called out (ms), or null; `won`: the goal instead. */
  over: number | null;
  won: boolean;
};

/** `view`: where Fox stands (canvas), and pixels a unit. */
export function drawWobble(ctx: CanvasRenderingContext2D, w: number, h: number, floor: number, c: WobbleScene, view: { x: number; s: number }) {
  const { s } = view;
  const { hits, now } = c;
  const grip = figures.popo?.timing?.grip;
  const reach = onFrame(grip?.CatchWait, 1)?.[0] ?? 7.28;
  const sx = (x: number) => view.x + x * s; // Fox's place is the stage's middle
  const sy = (y: number) => floor - y * s;
  drawFd(ctx, w, h, sx, sy);
  const clock = now / FRAME;
  const pummel = hits.findLast((x) => x.by === "pummel");
  const tilt = hits.findLast((x) => x.by === "tilt");
  // The last one that has landed.
  const landed = hits.findLast((x) => now - x.at >= LANDS * FRAME);
  const since = landed ? (now - landed.at) / FRAME - LANDS : Infinity;
  // Free once the last hit's hold has run out, not before.
  const last = hits.at(-1);
  const out = c.over !== null && !c.won ? (now - Math.max(c.over, (last?.at ?? 0) + (LANDS + HOLD) * FRAME)) / FRAME : -1;
  // Nana, on Fox's far side.
  const n = tilt ? (now - tilt.at) / FRAME - NANA_LATE : -1;
  const nf = n < 0 ? 99 : stopped(n, 6, hitlag(DAMAGE.tilt));
  const nana: [string, number] = nf <= 32 ? ["AttackS3S", nf] : ["Wait", looped("nana", "Wait", clock)];
  const nanaX = 10.5;
  drawFighter(ctx, "nana", nana[0], nana[1], sx(nanaX), sy(0), -1, s, NANA_COLOR);

  // Popo.
  const p = pummel ? (now - pummel.at) / FRAME : -1;
  const pf = p < 0 ? 99 : stopped(p, 12, hitlag(DAMAGE.pummel));
  const popo: [string, number] = out >= 0 ? (out < 30 ? ["CatchCut", out + 1] : ["CatchCut", 30]) : pf <= 25 ? ["CatchAttack", pf] : ["CatchWait", looped("popo", "CatchWait", clock)];
  const popoX = -reach - slid(out, 0.035);

  // Fox, his middle on Popo's hand; in the hit's freeze he shakes.
  const hand = out >= 0 ? reach : onFrame(grip?.[popo[0]], popo[1])?.[0] ?? reach;
  const freeze = landed ? hitlag(DAMAGE[landed.by]) : 0;
  const shake = out < 0 && since < freeze ? (Math.floor(since) % 2 ? 0.35 : -0.35) : 0;
  const u = since - freeze;
  const fox: [string, number] = out >= 0 ? ["CaptureCut", out + 1] : since < freeze ? ["CaptureDamageLw", 1] : u < 20 ? ["CaptureDamageLw", u + 1] : ["CaptureWaitLw", looped("fox-held", "CaptureWaitLw", clock)];
  drawFighter(ctx, "fox-held", fox[0], fox[1], sx(-reach + hand + shake + slid(out, 0.08)), sy(0), -1, s, FOX_COLOR);
  drawFighter(ctx, "popo", popo[0], popo[1], sx(popoX), sy(0), 1, s, POPO_COLOR);
  if (landed && out < 0) {
    const box = landed.by === "pummel" ? figures.popo?.timing?.hits?.CatchAttack?.boxes[0] ?? [7, 8, 4] : figures.nana?.timing?.hits?.AttackS3S?.boxes[1] ?? [6, 5, 4];
    const at = landed.by === "pummel" ? -reach + box[0] - 0.8 : nanaX - box[0] - 0.8;
    drawHitEffect(ctx, "normal", since, { x: sx(at), y: sy(box[1]), s, scale: 0.04 * DAMAGE[landed.by] + 0.3 });
  }
}
