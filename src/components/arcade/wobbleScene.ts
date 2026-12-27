// Wobble's picture (round 1664, Matthew: "The art and characters needs to be accurate to melee"; it was invented robots
// in round 1663): Popo holds Fox on Final Destination and pummels, Nana tilts, every pose and hit spark read from
// Matthew's disc (lib/timingArt.ts).
//
// Round 1666: drawn from the game's own frame-by-frame hold (lib/wobble.ts), as the running game showed it: Nana beside
// Popo, coming to his very place as she follows him; each hit's freeze, spark and white flash; and both sides sliding
// apart when it breaks.
import { colourAt } from "@/lib/replayColour";
import { aboveFloor, drawFd, drawHit, drawTogether, figures, looped, onFrame, type TimingWho } from "@/lib/timingArt";
import type { Hold } from "@/lib/wobble";

export const WOBBLE_FIGURES: readonly TimingWho[] = ["popo", "nana", "fox-held"];
export const POPO_COLOR = "#8f86ff";
export const NANA_COLOR = "#ff9ecb";
const FOX_COLOR = "#ffb347";
/** The hold breaking throws both back at 1 unit a frame (PlCo.dat), which each one's grip on the floor wears off: Fox 0.08, Popo 0.035. */
const slid = (n: number, grip: number) => {
  let gone = 0;
  for (let k = 1; k <= n + 1 && 1 - grip * k > 0; k++) gone += 1 - grip * k;
  return gone;
};
/** How far ahead of Popo Nana stands at the first press, and how much of it is left a frame later. */
const NANA_AHEAD = 3.4;
const NANA_NEARER = 0.951;

/** `hold`: as of frame `f` since the first press (before it, f counts up to 0). `view`: where Fox is held (canvas), and pixels a unit. */
export function drawWobble(ctx: CanvasRenderingContext2D, w: number, h: number, floor: number, c: { f: number; hold: Hold }, view: { x: number; s: number }) {
  const { s } = view;
  const { hold } = c;
  const f = Math.floor(c.f);
  const waiting = f < 0;
  const grip = figures.popo?.timing?.grip;
  const reach = onFrame(grip?.CatchWait, 1)?.[0] ?? 7.28;
  const sx = (x: number) => view.x + x * s; // Fox's place is the stage's middle
  const sy = (y: number) => floor - y * s;
  drawFd(ctx, w, h, sx, sy);
  const { popo, nana, fox } = hold;
  const held = (who: TimingWho, state: string, n: number) => looped(who, state, (waiting ? f : n) - 1);

  const hands: [string, number] = popo.act === "out" ? (popo.n < 30 ? ["CatchCut", Math.max(1, popo.n)] : ["Wait", looped("popo", "Wait", popo.n - 30)])
    : popo.act === "pummel" ? ["CatchAttack", Math.max(1, popo.n)] : ["CatchWait", held("popo", "CatchWait", popo.n)];
  const out = popo.act === "out" ? popo.n : -1;
  const popoX = -reach - (out >= 0 ? slid(out, 0.035) : 0);

  // Fox, his middle on Popo's hand. A hit's freeze shakes him.
  const hand = out >= 0 ? reach : onFrame(grip?.[hands[0]], hands[1])?.[0] ?? reach;
  const shake = hold.frozen ? (hold.frozen % 2 ? 0.35 : -0.35) : 0;
  const foxX = -reach + hand + shake + (out >= 0 ? slid(out, 0.08) : 0);
  const him: [string, number] = fox.act === "out" ? (fox.n < 30 ? ["CaptureCut", Math.max(1, fox.n)] : ["Wait1", looped("fox-held", "Wait1", fox.n - 30)])
    : fox.act === "hurt" ? ["CaptureDamageLw", Math.max(1, fox.n)] : ["CaptureWaitLw", held("fox-held", "CaptureWaitLw", fox.n)];
  const last = hold.hits.at(-1);
  const nanaX = -reach + NANA_AHEAD * NANA_NEARER ** Math.max(0, f);
  const her: [string, number] = nana.act === "tilt" ? ["AttackS3S", Math.max(1, nana.n)] : ["Wait", held("nana", "Wait", nana.n)];
  drawTogether(ctx, [
    { who: "popo", state: hands[0], frame: hands[1], x: sx(popoX), y: sy(0), dir: 1, color: POPO_COLOR },
    { who: "nana", state: her[0], frame: her[1], x: sx(nanaX), y: sy(0), dir: 1, color: NANA_COLOR },
    { who: "fox-held", state: him[0], frame: him[1], x: sx(foxX), y: sy(0), dir: -1, color: FOX_COLOR, tint: last ? colourAt(4, f - last.at) : null },
  ], s);

  aboveFloor(ctx, sy(-0.6), () => {
    for (const hit of hold.hits.slice(-2)) {
      const age = f - hit.at;
      if (age > 30) continue;
      const box = hit.by === "pummel" ? figures.popo?.timing?.hits?.CatchAttack?.boxes[0] ?? [7, 8, 4] : figures.nana?.timing?.hits?.AttackS3S?.boxes[1] ?? [6, 5, 4];
      const from = hit.by === "pummel" ? -reach : -reach + NANA_AHEAD * NANA_NEARER ** Math.max(0, hit.at);
      drawHit(ctx, age, sx(from + box[0] + 0.8), sy(box[1]), s, hit.damage);
    }
  });
}
