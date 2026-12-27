// The power shield trainer's picture (round 1664, Matthew: "The art and characters needs to be accurate to melee"; it
// was invented robots in round 1663). Falco or Fox fires the Blaster, or a slow strong attack comes, at Marth on Final
// Destination: every pose, the shield bubble, its flash and ripple, the muzzle's flash, the lasers and the hit sparks are
// read from Matthew's disc (lib/timingArt.ts). The trainer, its card and its link picture all draw this.
import { STAGES, fly, hitlag, knockback, launchAngle } from "@/lib/diSurvival";
import { MELEE_STATS } from "@/lib/characterStats.melee";
import { SHOOTERS, SWINGS, shieldPush, shieldStun, type PsMode, type PsTry } from "@/lib/powershield";
import { drawHitEffect, drawMoveEffect } from "@/lib/replayEffects";
import { BUBBLE, MARTH_SHIELD, drawBubble, drawFd, drawFighter, drawLaser, drawMuzzle, figures, looped, onFrame, type TimingWho } from "@/lib/timingArt";

export const PS_FIGURES: Record<PsMode, readonly TimingWho[]> = {
  laser: ["marth", "falco", "fox"],
  swing: ["marth", "captain-falcon", "bowser", "donkey-kong", "ganondorf"],
};
/** Which files a try needs. */
export const tryFigures = (tr: PsTry): TimingWho[] => ["marth", tr.who];

/** Marth's place: where on the picture (of its width), and pixels a unit. */
const VIEW = { laser: { at: 0.875, s: 6 }, swing: { at: 0.68, s: 8 } } as const;
const RED = "#ff6b5e";
const GOLD = "#ffd447";
const LASER_DAMAGE = 3;
/** How fast Marth stops sliding, units a frame each frame (PlMs.dat). */
const TRACTION = 0.06;
/** What's on Marth when an attack gets through (the trainer's choice): enough that he flies. */
const PERCENT = 60;

export type PsScene = {
  /** Frames since the attacker started (before 0: waiting). */
  f: number;
  /** The frame the shield came up on that count, or null. */
  press: number | null;
  /** What came of it, once known. */
  outcome: "power" | "block" | "hit" | null;
  /** The frame it became known that no shield came. */
  hitFrom: number;
};

/** The middle of Marth's shield from his feet, the way he faces. */
const middle = (frame: number) => onFrame(figures.marth?.timing?.grip?.GuardOn, frame) ?? [1.03, 8.35];

/** Where an attack's fighter stands so the hit on its first frame just reaches into the shield, from its middle. */
function reach(who: keyof typeof SWINGS): number {
  const { state, hit } = SWINGS[who];
  const t = figures[who]?.timing;
  const boxes = t?.hits?.[state]?.boxes ?? [[8, 9, 4]];
  const walked = onFrame(t?.travel?.[state], hit) ?? 0;
  const far = boxes.map(([x, y, r]) => {
    const d = r + MARTH_SHIELD;
    const dy = y - middle(8)[1];
    return Math.abs(dy) < d ? x + Math.sqrt(d * d - dy * dy) : 0;
  });
  return Math.max(...far) + walked - 1.5;
}

export function drawPowershield(ctx: CanvasRenderingContext2D, w: number, h: number, floor: number, tr: PsTry, c: PsScene, view: { at: number; s: number } = VIEW[tr.mode]) {
  const { s } = view;
  const { f } = c;
  const x0 = tr.mode === "laser" ? 30 : 12; // where on the stage Marth stands
  const sx = (x: number) => w * view.at + (x - x0) * s;
  const sy = (y: number) => floor - y * s;
  drawFd(ctx, w, h, sx, sy);
  const since = f - tr.lead;
  const shieldX = x0 - middle(8)[0];
  const edge = shieldX - MARTH_SHIELD * BUBBLE;
  const move = tr.mode === "swing" ? figures[tr.who]?.timing?.hits?.[SWINGS[tr.who].state]?.move : undefined;
  const damage = tr.mode === "laser" ? LASER_DAMAGE : move?.damage ?? 20;
  const freeze = hitlag(damage);

  // Marth: waiting, shielding, held in his shield, or hit.
  const struck = c.outcome === "hit" ? f - c.hitFrom : -1;
  const up = c.press !== null && f >= c.press && c.outcome !== "hit";
  const met = since >= 0 && (c.outcome === "power" || c.outcome === "block");
  const reflected = met && c.outcome === "power" && tr.mode === "laser";
  const stun = shieldStun(damage);
  let marthX = x0;
  let marthY = 0;
  let pose: [string, number] = ["Wait1", looped("marth", "Wait1", f)];
  let bubble: ["shield" | "block" | "reflect", number] | null = null;
  if (up) {
    const u = f - c.press!;
    pose = ["GuardOn", u + 1];
    bubble = ["shield", u];
    if (reflected) {
      if (since < 10) bubble = ["reflect", since];
    } else if (met) {
      const slid = since - freeze;
      if (slid >= 0) {
        if (slid < stun) pose = ["GuardDamage", 1 + (slid / stun) * 19];
        // Pushed back, slowing by his own grip on the floor.
        const v = shieldPush(damage, c.outcome === "power");
        const t = Math.min(slid, v / TRACTION);
        marthX += v * t - (TRACTION * t * t) / 2;
      }
      if (c.outcome === "block" && since < freeze + stun) bubble = ["block", since];
    }
    const down = since - (reflected ? 14 : freeze + stun + 10);
    if (met && down >= 0) {
      bubble = null;
      pose = down < 16 ? ["GuardOff", down + 1] : ["Wait1", looped("marth", "Wait1", down - 16)];
    }
  } else if (struck >= 0) {
    const free = f - tr.lead - freeze;
    if (tr.mode === "laser") {
      // Falco's laser makes him flinch; Fox's doesn't.
      if (tr.who === "falco") {
        if (free < 12) pose = ["DamageN1", Math.max(1, free + 1)];
      }
    } else if (move) {
      const kb = knockback(move, PERCENT, MELEE_STATS.marth.weight ?? 87);
      const path = fly(kb, launchAngle(move, 1), "marth", x0, STAGES.fd).points;
      const at = path[Math.max(0, Math.min(path.length - 1, Math.floor(free)))];
      if (free >= 0) [marthX, marthY] = at;
      pose = ["DamageFlyN", Math.max(1, free + 1)];
    }
  }

  // The attacker.
  const muzzleAt = (state: string, frame: number) => onFrame(figures[tr.who]?.timing?.muzzle?.[state], frame) ?? [8, 8, 0];
  if (tr.mode === "laser") {
    const { out, speed } = SHOOTERS[tr.who];
    const o = figures[tr.who];
    const [first, loop, end] = ["SpecialNStart", "SpecialNLoop", "SpecialNEnd"].map((k) => o?.states[k]?.length ?? 1);
    const shot = muzzleAt("SpecialNLoop", out - first + 1);
    const from = edge - tr.travel * speed; // where the shot leaves
    const x = from - shot[0];
    const age = f - out;
    // A reflected laser starts again from nothing and flies home as fast as it came (it/kinds/itfoxlaser.c, _Reflected).
    const back = since * speed;
    const home = reflected ? since - (tr.travel * speed + shot[0]) / speed : -1;
    const state: [string, number] = home >= 0 && tr.who === "falco" && home < 12 + 3 ? ["DamageN1", Math.max(1, home - 3 + 1)]
      : f < 0 ? ["Wait1", looped(tr.who, "Wait1", f)]
        : f < first ? ["SpecialNStart", f + 1]
          : f < first + loop ? ["SpecialNLoop", f - first + 1]
            : f < first + loop + end ? ["SpecialNEnd", f - first - loop + 1]
              : ["Wait1", looped(tr.who, "Wait1", f - first - loop - end)];
    drawFighter(ctx, tr.who, state[0], state[1], sx(x), sy(0), 1, s, RED);
    drawFighter(ctx, "marth", pose[0], pose[1], sx(marthX), sy(marthY), -1, s, GOLD);
    if (bubble) drawBubble(ctx, bubble[0], sx(marthX - middle(pose[0] === "GuardOn" ? pose[1] : 8)[0]), sy(middle(8)[1]), MARTH_SHIELD, s, bubble[1]);
    drawMuzzle(ctx, sx(from), sy(shot[1]), 1, shot[2], s, age);
    if (reflected) {
      if (home < 0) drawLaser(ctx, tr.who, sx(edge - back), sy(shot[1]), -speed, since, s);
      else drawHitEffect(ctx, "normal", home, { x: sx(x + 1), y: sy(shot[1]), s, scale: 0.42 });
    } else if (age >= 0 && !met && struck < 0) drawLaser(ctx, tr.who, Math.min(sx(from + age * speed), sx(x0 - 2)), sy(shot[1]), speed, age, s);
    if (struck >= 0) drawHitEffect(ctx, "normal", struck, { x: sx(x0 - 1), y: sy(shot[1]), s, scale: 0.42 });
    return { edge: sx(edge), y: sy(shot[1]), zone: 2 * speed * s };
  }
  const { state } = SWINGS[tr.who];
  const o = figures[tr.who];
  const long = o?.states[state]?.length ?? 60;
  const g = since < 0 ? f : since < freeze ? tr.lead : f - freeze; // both stop for the hit's freeze
  const walked = o?.timing?.travel?.[state];
  const x = shieldX - reach(tr.who) + (f < 0 ? 0 : onFrame(walked, g + 1) ?? 0);
  const waits = tr.who === "donkey-kong" ? "Wait" : "Wait1";
  drawFighter(ctx, "marth", pose[0], pose[1], sx(marthX), sy(marthY), -1, s, GOLD);
  if (bubble) drawBubble(ctx, bubble[0], sx(marthX - middle(pose[0] === "GuardOn" ? pose[1] : 8)[0]), sy(middle(8)[1]), MARTH_SHIELD, s, bubble[1]);
  const [name, frame] = f < 0 ? [waits, looped(tr.who, waits, f)] : g < long ? [state, g + 1] : [waits, looped(tr.who, waits, g - long)];
  drawFighter(ctx, tr.who, name, frame, sx(x), sy(0), 1, s, RED);
  if (tr.who === "captain-falcon" && f >= 0 && g < long) drawMoveEffect(ctx, "captain-falcon", 347, Math.floor(g) + 1, { x: sx(x), y: sy(0), facing: 1, vx: 0, vy: 0, s });
  if (struck >= 0) {
    const box = o?.timing?.hits?.[state]?.boxes.reduce((a, b) => (b[0] > a[0] ? b : a)) ?? [8, 9, 4];
    const hitX = shieldX - reach(tr.who) + (onFrame(walked, tr.lead + 1) ?? 0) + box[0];
    // The game's choice (ft/ftcoll.c): fire has its own, a launch of 180 or more the strong one.
    const spark = move?.element === 1 ? "fire" : move && knockback(move, PERCENT, MELEE_STATS.marth.weight ?? 87) >= 180 ? "strong" : "normal";
    drawHitEffect(ctx, spark, struck, { x: sx(Math.max(hitX, x0 - 3)), y: sy(box[1]), s, scale: spark === "normal" ? Math.min(1.5, 0.04 * damage + 0.3) : 1 });
  }
  return null;
}
