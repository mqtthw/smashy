// The power shield trainer's picture (round 1664, Matthew: "The art and characters needs to be accurate to melee"; it
// was invented robots in round 1663). Falco or Fox fires the Blaster, or a slow strong attack comes, at Marth on Final
// Destination: every pose and effect is read from Matthew's disc (lib/timingArt.ts). The trainer, its card and its link
// picture all draw this.
//
// Round 1666 (Matthew: "Speed, gameplay, feel, and look should all match with the same input timing"): what's drawn on a
// frame is what the running game showed on it, compared picture by picture: where the shot is, how long each side is
// frozen, how far each slides, how the shield shrinks, and which effect plays. Not drawn: capes hang as they were
// animated (the game swings them), and the screen's own shake.
import { STAGES, fly, hitlag, knockback, launchAngle } from "@/lib/diSurvival";
import { MELEE_STATS } from "@/lib/characterStats.melee";
import { FALCO, FOX, SWINGS, SWING_DISTANCE, hopHeight, hopLands, hopReturn, playTry, pressWindow, pushedBack, shieldHold, type PsHold, type PsMode, type PsTry } from "@/lib/powershield";
import { colourAt } from "@/lib/replayColour";
import { drawHitEffect, drawMoveEffect } from "@/lib/replayEffects";
import { BUBBLE, aboveFloor, drawBubble, drawEffect, drawFd, drawFighter, drawHit, drawLaser, drawMarks, figures, looped, markColor, marthShield, onFrame, type TimingWho } from "@/lib/timingArt";

export const PS_FIGURES: Record<PsMode, readonly TimingWho[]> = {
  laser: ["marth", "falco"],
  fox: ["marth", "fox"],
  swing: ["marth", "captain-falcon", "bowser", "donkey-kong", "ganondorf"],
};
/** Which files a try needs. */
export const tryFigures = (tr: PsTry): TimingWho[] => ["marth", tr.who];

/** Marth's place: where on the picture (of its width), and pixels a unit. */
const VIEW = { laser: { at: 0.875, s: 6 }, fox: { at: 0.875, s: 6 }, swing: { at: 0.68, s: 8 } } as const;
const RED = "#ff6b5e";
const GOLD = "#ffd447";
const LASER_DAMAGE = 3;
/** What's on Marth when an attack gets through (the trainer's choice): enough that he flies. */
const PERCENT = 60;
/** Frames the coming shield shows before the standing one (GuardOn), and a reflecting one before it's back. */
const RISES = 8;
const REFLECTS = 10;

export type PsScene = {
  /** Frames since the attacker started (before 0: waiting). */
  f: number;
  /** The presses so far, on that count. */
  holds: readonly PsHold[];
};

/** Someone made to flinch slides from `v`, slowing by `grip` a frame, once the freeze is over. */
const slide = (frames: number, v: number, grip: number) => {
  let gone = 0;
  for (let k = 0, now = v; k < frames && now > 0; k++, now -= grip) gone += now;
  return gone;
};

export function drawPowershield(ctx: CanvasRenderingContext2D, w: number, h: number, floor: number, tr: PsTry, c: PsScene, view: { at: number; s: number } = VIEW[tr.mode]) {
  const { s } = view;
  const f = Math.floor(c.f);
  const x0 = tr.mode === "swing" ? 12 : 30; // where on the stage Marth stands
  const sx = (x: number) => w * view.at + (x - x0) * s;
  const sy = (y: number) => floor - y * s;
  drawFd(ctx, w, h, sx, sy);
  const { meet, marth } = playTry(tr, c.holds, f);
  const since = meet ? f - meet.at : -1;
  const move = tr.mode === "swing" ? figures[tr.who]?.timing?.hits?.[SWINGS[tr.who].state]?.move : undefined;
  const damage = tr.mode === "swing" ? move?.damage ?? 20 : LASER_DAMAGE;
  const struck = meet?.kind === "hit";
  const hold = meet && !struck && meet.kind !== "reflect" ? shieldHold(tr, meet) : null;
  const frozen = struck ? hitlag(damage) : hold?.freeze ?? 0;

  // Marth.
  let marthX = x0 + marth.slid;
  let marthY = 0;
  let pose: [string, number] = ["Wait1", looped("marth", "Wait1", f)];
  if (marth.act === "shield") pose = ["GuardOn", marth.age + 1];
  else if (marth.act === "drop") pose = ["GuardOff", marth.n + 1];
  else if (marth.act === "stun" && hold) pose = ["GuardDamage", since < hold.freeze ? 1 : ((since - hold.freeze + 1) * 20) / (hold.stun - hold.freeze + 0.9)];
  else if (struck && tr.mode === "laser") {
    marthX += slide(since - frozen + 1, 0.64, 0.06);
    if (marth.act === "hit") pose = [tr.hop.fire === 18 ? "DamageLw1" : tr.hop.fire === 12 ? "DamageHi1" : "DamageN1", Math.max(1, since - frozen + 2)];
  } else if (struck && move) {
    const kb = knockback(move, PERCENT, MELEE_STATS.marth.weight ?? 87);
    const path = fly(kb, launchAngle(move, 1), "marth", x0, STAGES.fd).points;
    if (since >= frozen) [marthX, marthY] = path[Math.min(path.length - 1, since - frozen + 1)];
    pose = ["DamageFlyN", Math.max(1, since - frozen + 2)];
  }
  // A hit's flash is over his whole body: white, or the flicker of a fiery one; a power shield has its own.
  const tint = since < 0 ? null : struck ? colourAt(move?.element === 1 ? 12 : 4, since) : meet?.kind === "power" ? colourAt(118, since) : null;
  const size = marthShield(marth.health);
  const grip = onFrame(figures.marth?.timing?.grip?.[pose[0]] ?? figures.marth?.timing?.grip?.GuardOn, pose[1]) ?? [1.03, 8.35];
  const [cx, cy] = [marthX - grip[0], grip[1]]; // the bubble's middle

  const drawMarth = () => {
    drawFighter(ctx, "marth", pose[0], pose[1], sx(marthX), sy(marthY), -1, s, GOLD, tint);
    // The bubble: none while he's held in a power shielded attack.
    const up = marth.act === "shield" || (marth.act === "stun" && meet?.kind === "block");
    if (!up) return;
    const lit = meet?.kind === "reflect" && since < REFLECTS;
    if (marth.act === "stun") drawBubble(ctx, "block", sx(cx), sy(cy), size, s, since);
    else if (lit) drawBubble(ctx, "reflect", sx(cx), sy(cy), size, s, since);
    else if (marth.age < RISES && !meet) drawBubble(ctx, "rise", sx(cx), sy(cy), size, s, marth.age);
    else drawBubble(ctx, "shield", sx(cx), sy(cy), size, s, marth.age - RISES);
    aboveFloor(ctx, sy(-1), () => {
      if (lit) drawEffect(ctx, "burst", since, sx(cx), sy(cy), s);
      else if (!meet) drawEffect(ctx, "riseGlow", marth.age, sx(cx), sy(cy), s);
    });
  };
  /** Where a hit from (x, y) meets the shield. */
  const touch = (x: number, y: number): [number, number] => {
    const [dx, dy] = [x - cx, y - cy];
    const d = Math.hypot(dx, dy) || 1;
    const r = Math.min(d, size * BUBBLE);
    return [cx + (dx / d) * r, cy + (dy / d) * r];
  };

  if (tr.mode !== "swing") {
    const { who, travel } = tr;
    const hop = tr.mode === "laser" ? tr.hop : null;
    const { speed } = hop ? FALCO : FOX;
    const out = hop ? hop.fire + FALCO.out : FOX.out;
    const x = x0 - (hop ? hop.gap : 18) - speed * travel;
    const ahead = hop ? FALCO.muzzle : FOX.muzzle[0];
    const y = hop ? hop.y : FOX.muzzle[1];
    const shotAt = (g: number) => x + ahead + speed * (g - out);
    // Reflected, it's back where it was the frame before and flies home as fast as it came.
    const back = meet?.kind !== "reflect" ? null : hop ? hopReturn(hop, travel) : meet.at + travel + 2;
    const home = back === null ? -1 : f - back;
    // The shooter: Falco's short hop, his shot on the way down and his landing (its first frames are also the jump's crouch).
    let state: [string, number];
    if (hop) {
      const lands = hopLands(hop);
      const drawn = hop.fire + FALCO.draw;
      state = f < 0 || f >= lands + 30 ? ["Wait1", looped(who, "Wait1", f < 0 ? f : f - lands - 30)]
        : f < FALCO.crouch ? ["Landing", Math.max(1, f)]
          : f < hop.fire ? ["JumpF", Math.max(1, f - FALCO.crouch)]
            : f < drawn ? ["SpecialAirNStart", f - hop.fire + 1]
              : f < Math.max(lands, out) ? ["SpecialAirNLoop", Math.max(1, f - drawn)]
                : ["Landing", Math.max(1, f - lands)];
      if (home >= 0) state = home < 13 ? [hop.fire === 18 ? "DamageN1" : "DamageHi1", Math.max(1, home - 2)] : ["Wait1", looped(who, "Wait1", home - 13)];
    } else state = f < 0 || f >= FOX.stand ? ["Wait1", looped(who, "Wait1", f < 0 ? f : f - FOX.stand)]
      : f < FOX.loop ? ["SpecialNStart", f + 1]
        : f < FOX.end ? ["SpecialNLoop", Math.max(1, f - FOX.loop)]
          : ["SpecialNEnd", Math.max(1, f - FOX.end)];
    const pushed = home >= 0 && hop ? slide(home - 3, 0.62, 0.08) : 0;
    const up = hop ? hopHeight(hop, f) : 0;
    drawFighter(ctx, who, state[0], state[1], sx(x - pushed), sy(up), 1, s, RED, home >= 0 ? colourAt(4, home) : null);
    drawMarth();
    const loop = hop ? "SpecialAirNLoop" : "SpecialNLoop";
    const looping = hop ? hop.fire + FALCO.draw : FOX.loop;
    const from = hop ? hopHeight(hop, out) : 0; // how high he was as he fired
    if (hop && f >= FALCO.crouch) drawMarks(ctx, who, "JumpF", f - FALCO.crouch, sx(x), sy(0), s);
    // The lowest is fired as he lands, so it flashes at his hand; what's under the floor doesn't show.
    const low = hop !== null && out >= hopLands(hop);
    if (hop) drawEffect(ctx, "dustPower", f - hopLands(hop), sx(x), sy(0), s);
    const muzzles = figures[who]?.timing?.muzzle;
    const barrel = (low ? muzzles?.Landing?.[0] : onFrame(muzzles?.[loop], out - looping)) ?? [ahead, y - from, 0];
    const flash = () => {
      if (f >= looping) drawMarks(ctx, who, loop, f - looping, sx(x), sy(from), s);
      drawEffect(ctx, "muzzle", f - out, sx(x + barrel[0]), sy(from + barrel[1]), s, 1, low ? 0 : barrel[2]);
    };
    if (hop && from < 2) aboveFloor(ctx, sy(0), flash);
    else flash();
    if (f >= out && !meet) drawLaser(ctx, who, sx(shotAt(f)), sy(y), speed, f - out, s);
    else if (meet?.kind === "reflect") {
      if (home < 0) drawLaser(ctx, who, sx(shotAt(meet.at) - speed * since), sy(y), since ? -speed : speed, since || travel, s);
      else drawHit(ctx, home, sx(x + 1), sy(y), s, LASER_DAMAGE);
    } else if (meet?.kind === "block") {
      const [bx, by] = touch(x0 - 20, y);
      drawEffect(ctx, "sparkBlock", since, sx(bx), sy(by), s);
    } else if (struck) drawHit(ctx, since, sx(x0 - 1), sy(y), s, LASER_DAMAGE);
    // Where the laser is on the frames a press counts, and how far it goes in one.
    const [first, last] = pressWindow(tr);
    return { x: sx(shotAt(first - 0.5)), w: (last + 1 - first) * speed * s, y: sy(y), step: speed * s };
  }

  // An attack: both stop for the hit's freeze, then the shield pushes the attacker back too.
  const { who } = tr;
  const { state, hit, body } = SWINGS[who];
  const o = figures[who];
  const long = (o?.states[state]?.length ?? 60) - 2;
  const g = since < 0 ? f : Math.max(meet!.at, f - frozen); // the move's own frame
  const walked = (n: number) => onFrame(o?.timing?.travel?.[state], n + 1) ?? 0;
  // Ganondorf was recorded from closer: his elbow has to be where the game had it on the frame it hits.
  const from = x0 - (who === "bowser" ? 24 : who === "ganondorf" ? 21.48 : SWING_DISTANCE);
  const pushed = hold ? pushedBack(who, since - hold.freeze + 1) : 0;
  const x = from + (f < 0 ? 0 : walked(Math.min(g, long))) - pushed;
  const waits = who === "donkey-kong" ? "Wait" : "Wait1";
  const [name, frame] = f < 0 ? [waits, looped(who, waits, f)] : g < long ? [state, g + 1] : [waits, looped(who, waits, g - long)];
  drawMarth();
  const glow = g < long && f >= 0 ? markColor(who, state, g + 1) : null;
  drawFighter(ctx, who, name, frame, sx(x), sy(0), 1, s, RED, glow?.tint, glow?.light);
  if (who === "captain-falcon" && f >= 0 && g < long) drawMoveEffect(ctx, "captain-falcon", 347, g + 1, { x: sx(x), y: sy(0), facing: 1, vx: 0, vy: 0, s });
  // (The dust stays where it was raised.)
  if (f >= 0) drawMarks(ctx, who, state, f + 1, sx(from + walked(Math.min(g, hit))), sy(0), s);
  if (meet?.kind === "power") drawEffect(ctx, "dustPower", since, sx(x0), sy(0), s, -1);
  if (meet) {
    const box = (o?.timing?.hits?.[state]?.boxes ?? [[8, 9, 4]]).reduce((a, b) => (b[0] + b[2] > a[0] + a[2] ? b : a));
    const [bx, by] = [from + walked(struck ? body : meet.at) + box[0], box[1]];
    if (struck) {
      // The game's choice (ft/ftcoll.c): fire has its own, a launch of 180 or more the strong one.
      const at: [number, number] = [sx(Math.min(x0 + 1, Math.max(bx + box[2] * 0.6, x0 - 3))), sy(by)];
      const spark = move?.element === 1 ? "fire" : move && knockback(move, PERCENT, MELEE_STATS.marth.weight ?? 87) >= 180 ? "strong" : null;
      aboveFloor(ctx, sy(-1), () => {
        if (spark) drawHitEffect(ctx, spark, since, { x: at[0], y: at[1], s, scale: 1 });
        else drawHit(ctx, since, at[0], at[1], s, damage);
      });
    } else {
      const [tx, ty] = touch(bx, by);
      aboveFloor(ctx, sy(-1), () => drawEffect(ctx, meet.kind === "power" ? "sparkPower" : "sparkBlock", since, sx(tx - marth.slid), sy(ty), s));
    }
  }
  return null;
}
