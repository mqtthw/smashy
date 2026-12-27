// Drawing one frame of a replay or clip on a canvas (round 1043: moved out of the replay player so the feed's clip
// player and the video download draw exactly the same picture). Characters as painted from the game
// (lib/replayFigures.ts, lib/outlines.ts paintFigure), on the stage's real shape (lib/stageDraw.ts), with shields,
// items, port tags and the clock; and the review layers: trails, what each character is doing, their controllers,
// and the damage and stocks along the bottom.
import { mirrorState, paintFigure, sheetsIn, spriteReady } from "./outlines";
import { colourOf } from "./replayClip";
import { REPLAY_CHARACTERS, figureFrame, figureMiddle, figurePick, shieldAlpha, shieldPress, shieldRadius, shieldShift, shieldTilt, type ReplayFigures } from "./replayFigures";
import { inCostume } from "./costume";
import { drawMeleeClock, drawMeleeHud, type HudPlayer } from "./meleeHud";
import { quakeOffset } from "./screenQuake";
import { drawHitEffect, drawMoveEffect, moveTurn } from "./replayEffects";
import { stadiumForms, stadiumScreen } from "./stadiumForms";
import { drawDiscItem } from "./replayItems";
import { fighterColour } from "./replayColour";
import { drawRespawnPlatform, platformAge } from "./replayPlatform";
import { BUTTONS, cameraBox, clockText, type Track, type Watch, type WatchItem } from "./replayWatch";
import { STAGES } from "./diSurvival";
import { drawStage, drawStageArt, movingPlatforms, stadiumPlain } from "./stageDraw";
import { STAGE_SHAPES } from "./stageShapes.data";

/** Port colours as the game shows them (red, blue, yellow, green), and a light fill of each. */
export const PORT_INK = ["#ff5a4f", "#4f8cff", "#ffd447", "#4fd46b"];
export const PORT_FILL = ["#ffc2bd", "#c2d6ff", "#ffecb0", "#c2f2cc"];
// Shielding (GuardOn, Guard, GuardOff, GuardSetOff, GuardReflect: the shared action states 178-182).
const GUARD = new Set([178, 179, 180, 181, 182]);
// Coming back on the platform after losing a stock (Rebirth, RebirthWait).
const REBIRTH = new Set([12, 13]);
// Blast lines for a stage the player has no shape for: a generous box.
const ANY_STAGE = { left: -250, right: 250, top: 220, bottom: -150, edge: 80 };
/** How many frames a trail shows: half a second. */
const TRAIL = 30;

/** Where the camera looks: everyone, the whole stage, or one player (by port). */
export type CameraMode = "follow" | "stage" | number;
export type DrawOptions = {
  camera: CameraMode;
  /** Closer in (above 1) or further out (below 1) than the camera's own choice. */
  zoom: number;
  /** Each character's path over the last half second. */
  trails: boolean;
  /** What each character is doing, and for how many frames. */
  actions: boolean;
  /** Each player's controller, drawn small along the bottom. */
  inputs: boolean;
  /** Damage, stocks and names along the bottom (the clip player and videos; the full player shows them below). */
  hud: boolean;
  /** Each move's hitboxes as the game makes them (round 1093). */
  hitboxes?: boolean;
};
export const DEFAULT_DRAW: DrawOptions = { camera: "follow", zoom: 1, trails: false, actions: false, inputs: false, hud: false, hitboxes: false };

/** The camera, eased between frames while playing (kept by the caller between draws). */
export type Cam = { cx: number; cy: number; w: number; at: number } | null;

/**
 * What a character is doing as players say it, from the game's animation name: the attacks by their usual short
 * names (Fair, Up B), everything else by the game's own name, made readable. Null for none.
 */
export function actionLabel(anim: string | null | undefined): string | null {
  if (!anim) return null;
  const SHORT: [RegExp, string][] = [
    [/^T[A-Z]/, "Thrown"], // the thrower's animation for a thrown character (round 1140)
    [/^Attack1[1-3]/, "Jab"], [/^Attack100/, "Rapid jab"], [/^AttackDash/, "Dash attack"], [/^AttackS3/, "Ftilt"], [/^AttackHi3/, "Utilt"], [/^AttackLw3/, "Dtilt"],
    [/^AttackS4/, "Fsmash"], [/^AttackHi4/, "Usmash"], [/^AttackLw4/, "Dsmash"], [/^AttackAirN/, "Nair"], [/^AttackAirF/, "Fair"], [/^AttackAirB/, "Bair"],
    [/^AttackAirHi/, "Uair"], [/^AttackAirLw/, "Dair"], [/^LandingAir(N|F|B|Hi|Lw)/, "Landing lag"], [/^Landing/, "Landing"], [/^Catch(Dash)?$/, "Grab"],
    [/^CatchWait/, "Holding"], [/^CatchAttack/, "Pummel"], [/^Throw(F|B|Hi|Lw)/, "Throw"], [/^Capture/, "Grabbed"], [/^Guard/, "Shield"],
    [/^Escape(F|B)$/, "Roll"], [/^Escape$/, "Spot dodge"], [/^EscapeAir/, "Air dodge"], [/^Passive(Stand)?(F|B)/, "Tech roll"], [/^Passive/, "Tech"],
    [/^Down(Bound|Wait)/, "Missed tech"], [/^DownStand/, "Getup"], [/^DownAttack/, "Getup attack"], [/^DownFoward|^DownBack/, "Getup roll"],
    [/^Cliff(Catch|Wait)/, "On ledge"], [/^CliffClimb/, "Ledge getup"], [/^CliffAttack/, "Ledge attack"], [/^CliffEscape/, "Ledge roll"], [/^CliffJump/, "Ledge jump"],
    [/^DamageFly/, "Launched"], [/^DamageFall/, "Tumble"], [/^Damage/, "Hitstun"], [/^Special(Air)?N/, "Neutral B"], [/^Special(Air)?S/, "Side B"],
    [/^Special(Air)?Hi/, "Up B"], [/^Special(Air)?Lw/, "Down B"], [/^Wait/, "Standing"], [/^Squat/, "Crouch"], [/^Dash/, "Dash"], [/^Run/, "Run"],
    [/^Turn/, "Turn"], [/^Walk/, "Walk"], [/^KneeBend/, "Jumpsquat"], [/^Jump(F|B)/, "Jump"], [/^JumpAerial/, "Double jump"], [/^Fall/, "Falling"],
    [/^Pass$/, "Platform drop"], [/^Ottotto/, "Teeter"], [/^Rebirth/, "Respawn"], [/^Dead/, "KO"], [/^Furafura/, "Dizzy"], [/^FuraSleep|^Sleep/, "Asleep"],
  ];
  for (const [re, name] of SHORT) if (re.test(anim)) return name;
  return anim.replace(/([a-z])([A-Z])/g, "$1 $2");
}

/**
 * Whether the painted pictures frames `from` to `to` show are ready, in each player's costume (round 1140: the player
 * starts once the first seconds' are, and waits, as a video does, when it catches up with ones still loading, so no
 * character is drawn from the outline part way through). In-between frames aren't waited for: the whole frame
 * next to one is drawn until it's in. Every picture missing is asked for (and recoloured) at once: stopping at the first
 * one started them a quarter second apart (round 1667).
 */
export function replayPicturesIn(w: Watch, figures: Record<number, ReplayFigures | null>, from: number, to: number): boolean {
  const seen = new Set<string>();
  let all = true;
  for (const tr of w.tracks) {
    for (let i = Math.max(0, from); i <= Math.min(to, w.frames - 1); i++) {
      if (!tr.present[i]) continue;
      const kind = tr.kind[i];
      const base = figures[kind];
      if (!base?.sprites) continue;
      const pick = figurePick(base, w.tracks, tr, i);
      const at = pick && base.sprites.frames[mirrorState(base, pick.anim, tr.facing[i] < 0)]?.[pick.frame - 1];
      if (!at) continue;
      const key = `${tr.port}|${kind}|${at[0]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!sheetsIn(inCostume(base, kind === 11 ? "nana" : (REPLAY_CHARACTERS[kind] ?? ""), tr.costume), [at[0]])) all = false;
    }
  }
  return all;
}

/** Draws frame `frame` of `w` filling a W×H canvas area. `cam` is the eased camera; the new one is returned. */
export function drawReplay(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  w: Watch,
  frame: number,
  figures: Record<number, ReplayFigures | null>,
  cam: Cam,
  opts: DrawOptions = DEFAULT_DRAW,
): Cam {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#0a0c1e";
  ctx.fillRect(0, 0, W, H);
  const blast = w.stage ? STAGES[w.stage as keyof typeof STAGES] : ANY_STAGE;
  // KO'd (the shared Dead states 0-10, until they respawn): out of the camera and untagged, as the game's camera
  // stops following them.
  const shown = w.tracks.filter((tr) => tr.present[frame]);
  const inPlay = shown.filter((tr) => tr.state[frame] > 10);
  // Room below for the damage row and the controllers, when they're drawn.
  // The HUD sits over the bottom of the picture, as in the game; the controllers get a strip of their own.
  const bottomRoom = opts.inputs ? 56 + (opts.hud ? 56 : 0) : 0;
  const viewH = Math.max(60, H - bottomRoom);
  const small = W < 500;
  const minW = (small ? 85 : 120) / opts.zoom;
  let target: { cx: number; cy: number; w: number };
  if (opts.camera === "stage") {
    const e = blast.edge;
    target = cameraBox([[-e - 10, -25], [e + 10, 70]], W / viewH, blast, ((e + 40) * 2) / opts.zoom);
  } else {
    const one = typeof opts.camera === "number" ? inPlay.filter((tr) => tr.port === opts.camera && !tr.follower) : inPlay;
    target = cameraBox((one.length ? one : inPlay).map((tr) => [tr.x[frame], tr.y[frame]]), W / viewH, blast, typeof opts.camera === "number" ? minW * 0.8 : minW);
  }
  // The camera eases toward where it should be while playing, and jumps when you scrub.
  let now: NonNullable<Cam>;
  if (!cam || Math.abs(cam.at - frame) > 10) now = { ...target, at: frame };
  else {
    const k = 0.12;
    now = { cx: cam.cx + (target.cx - cam.cx) * k, cy: cam.cy + (target.cy - cam.cy) * k, w: cam.w + (target.w - cam.w) * k, at: frame };
  }
  const s = W / now.w; // pixels a game unit
  // The screen shaking on a hard hit (round 1058, lib/screenQuake.ts): the camera moved by the game's own shake.
  const [qx, qy] = quakeOffset(w.quakes, frame);
  const sx = (x: number) => W / 2 + (x - now.cx - qx) * s;
  const sy = (y: number) => viewH / 2 - (y - now.cy - qy) * s;

  const shape = w.stage ? STAGE_SHAPES[w.stage] : null;
  // The stage as the game draws it (round 1044); its outline where there's no picture (the public copy, still loading).
  const heights = w.fod ? { fodLeft: w.fod.left[frame], fodRight: w.fod.right[frame] } : undefined;
  // The stage's own frame count runs from when it loads, 123 frames before "GO!" (frame -123), for the live drawing.
  // Pokémon Stadium's form on this frame (round 1121), drawn over the stadium in the live stage.
  const extras = w.stage === "stadium" ? stadiumForms(w.stadium ?? [], frame) : undefined;
  const screen = w.stage === "stadium" ? stadiumScreen(w.stadium ?? [], frame) : null;
  const stageFrame = w.firstFrame + frame + 123;
  if (!drawStageArt(ctx, w.stage, sx, sy, heights, stageFrame, extras, screen) && shape) {
    // The plain look (round 1150), with what moves (round 1151): Fountain's platforms, Yoshi's Story's cloud, and
    // Pokémon Stadium's form on this frame in place of its everyday platforms.
    const plain = extras?.length ? stadiumPlain(shape, extras) : null;
    if (plain) drawStage(ctx, plain.shape, sx, sy, (px) => px, undefined, plain.lines, plain.floor);
    else drawStage(ctx, shape, sx, sy, (px) => px, undefined, movingPlatforms(w.stage, heights, stageFrame));
  }

  // Trails: where each character's middle has been over the last half second, fading out.
  if (opts.trails) {
    for (const tr of shown) {
      const col = PORT_INK[colourOf(tr)];
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      for (let i = Math.max(1, frame - TRAIL); i <= frame; i++) {
        if (!tr.present[i] || !tr.present[i - 1] || Math.hypot(tr.x[i] - tr.x[i - 1], tr.y[i] - tr.y[i - 1]) > 30) continue;
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.85 * (1 - (frame - i) / TRAIL);
        ctx.beginPath();
        ctx.moveTo(sx(tr.x[i - 1]), sy(tr.y[i - 1] + 8));
        ctx.lineTo(sx(tr.x[i]), sy(tr.y[i] + 8));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  // Projectiles and items, each drawn in its own look (round 1049); others as small gold dots.
  // From its own model on the disc where there's a picture for its kind (round 1102: lasers, needles), else by hand.
  for (const it of w.items[frame] ?? []) if (!drawDiscItem(ctx, w.items, frame, it, sx(it.x), sy(it.y), s)) drawItem(ctx, it, sx(it.x), sy(it.y), s, frame);

  // Port tags (and what each is doing), drawn after everyone so they sit on top and stack when they'd overlap.
  const tags: { x: number; top: number; ink: string; port: number; text: string | null }[] = [];
  const boxes: Boxes[] = []; // hitboxes, drawn over everyone (round 1093)
  // Characters: followers (Nana) behind, then the rest.
  for (const tr of [...shown].sort((a, b) => Number(b.follower) - Number(a.follower))) {
    const col = colourOf(tr);
    const kind = tr.kind[frame];
    // In the costume the player picked (round 1047; Nana has her own colours on Popo's pictures).
    const base = figures[kind] ?? null;
    const f = base ? inCostume(base, kind === 11 ? "nana" : (REPLAY_CHARACTERS[kind] ?? ""), tr.costume) : null;
    const state = tr.state[frame];
    // A held shield tilts with the stick (round 1053): the body's pose and where the bubble sits.
    const tilt = GUARD.has(state) ? shieldTilt(tr.jx, tr.jy, tr.facing, tr.state, frame) : null;
    // Round 1140: the thrower's animation when thrown, the last pose where a state starts none, half frames.
    const pick = figurePick(f, w.tracks, tr, frame);
    if (opts.hitboxes && pick && f?.hits?.[pick.anim]) {
      const on = f.hits[pick.anim].find(([fr]) => fr === pick.frame)?.[1];
      if (on?.length) boxes.push({ x: tr.x[frame], y: tr.y[frame], facing: tr.facing[frame], on, grab: pick.anim.startsWith("Catch") });
    }
    // Hitlag (round 1049): a character hit (or hit on their shield) shakes on the spot while the hit freezes the game.
    const shaking = tr.hitlag[frame] > 0 && (isDamage(state) || GUARD.has(state));
    const x = sx(tr.x[frame]) + (shaking ? (frame % 2 ? 1 : -1) * 1.1 * s : 0);
    const y = sy(tr.y[frame]);
    const who = REPLAY_CHARACTERS[kind] ?? "?";
    // The respawn platform (round 1195, lib/replayPlatform.ts), under the main fighter while they're on it.
    if (REBIRTH.has(state) && !tr.follower) drawRespawnPlatform(ctx, x, y, s, platformAge(tr.state, tr.present, frame), kind);
    // How far they move this frame: to the next frame while the move goes on (its first frame has the speed it starts
    // with, not the last move's), else from the one before.
    const goesOn = frame + 1 < w.frames && tr.present[frame + 1] && tr.state[frame + 1] === state;
    const moving = frame > 0 && tr.present[frame - 1];
    const vx = goesOn ? tr.x[frame + 1] - tr.x[frame] : moving ? tr.x[frame] - tr.x[frame - 1] : 0;
    const vy = goesOn ? tr.y[frame + 1] - tr.y[frame] : moving ? tr.y[frame] - tr.y[frame - 1] : 0;
    if (pick && f) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale((tr.facing[frame] * s) / f.unit, s / f.unit);
      // A move that turns with the flight (round 1131: Fox's and Falco's up-B) turns the body as the game does.
      const turn = moveTurn(who, state, tr.facing[frame], vx, vy);
      if (turn) {
        ctx.translate(turn.pivot[0] * f.unit, -turn.pivot[1] * f.unit);
        ctx.rotate(-turn.angle);
        ctx.translate(-turn.pivot[0] * f.unit, turn.pivot[1] * f.unit);
      }
      // Painted from the game, rimmed in the port's colour (the outline, filled light, until its picture loads).
      // Can't be hit, on the respawn platform, or teching (round 1195, lib/replayColour.ts): the game's own colour
      // laid over them, as it tints the fighter.
      const tint = fighterColour(tr, frame);
      // The pose half way to the next frame (round 1140) once its picture is in, else the whole frame.
      const half = pick.half !== undefined && spriteReady(f, mirrorState(f, `${pick.anim}~`, tr.facing[frame] < 0), pick.half + 1);
      paintFigure(ctx, f, `r:${who}`, half ? `${pick.anim}~` : pick.anim, half ? pick.half! + 1 : pick.frame, 1, PORT_INK[col], PORT_FILL[col], tint);
      ctx.restore();
      // The move's effect from the disc (round 1094: Fox's up-B fire and reflector), at its joint.
      drawMoveEffect(ctx, who, state, tr.counter[frame], { x, y, facing: tr.facing[frame], vx, vy, s });
    } else if (!f) {
      // No figures (the open-source copy, or offline): a marker where they stand.
      ctx.fillStyle = PORT_FILL[col];
      ctx.beginPath();
      ctx.ellipse(x, y - 6 * s, 4 * s, 6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (GUARD.has(state) && tr.shield[frame] > 0) {
      // The shield bubble, at the game's size for the health left and how hard it's pressed (light shield: bigger and
      // fainter), round the middle of the body, in the port's colour, brighter at its rim.
      const press = shieldPress(tr.trig[frame] / 100, !!(tr.btn[frame] & (BUTTONS.l | BUTTONS.r)));
      const r = shieldRadius(kind, tr.shield[frame], press) * s;
      const solid = shieldAlpha(press);
      // The middle of the body when not tilted (the tilted pose leans away from it), moved as far as the tilt takes it.
      const rest = f && f.names[178] ? f.states[f.names[178]] : null;
      const mid = f && pick ? figureMiddle((tilt && rest?.length ? rest[rest.length - 1] : null) ?? f.states[pick.anim][pick.frame - 1]) : null;
      const [tx, ty] = shieldShift(kind, tilt);
      const my = (mid ? y + (mid[1] / f!.unit) * s : y - 8 * s) - ty * s;
      const mx = (mid ? x + ((mid[0] * tr.facing[frame]) / f!.unit) * s : x) + tx * tr.facing[frame] * s;
      const [cr, cg, cb] = hexRgb(PORT_INK[col]);
      const bubble = ctx.createRadialGradient(mx - r * 0.3, my - r * 0.35, r * 0.1, mx, my, r);
      bubble.addColorStop(0, `rgba(255,255,255,${0.35 * solid})`);
      bubble.addColorStop(0.45, `rgba(${cr},${cg},${cb},${0.28 * solid})`);
      bubble.addColorStop(1, `rgba(${cr},${cg},${cb},${0.65 * solid})`);
      ctx.fillStyle = bubble;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${0.9 * solid})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // Whose is whose: a small port tag over the head, and what they're doing under it.
    if (!tr.follower && state > 10) {
      const anim = pick?.anim ?? f?.names[state];
      const label = opts.actions ? actionLabel(anim) : null;
      // Landing from an aerial: whether the L-cancel came out (the replay records it, round 1049).
      const lc = anim?.startsWith("LandingAir") && tr.lc[frame] ? (tr.lc[frame] === 1 ? " · L-cancel ✓" : " · L-cancel ✗") : "";
      tags.push({ x, top: y - 20 * s - 4, ink: PORT_INK[col], port: tr.port, text: label ? `${label} · ${Math.max(1, Math.floor(tr.counter[frame]) + 1)}${lc}` : null });
    }
  }
  drawHitboxes(ctx, boxes, sx, sy, s);
  for (const tr of shown) if (!drawDiscHitSpark(ctx, tr, shown, figures, frame, sx, sy, s)) drawHitSpark(ctx, tr, frame, sx, sy, s);
  for (const tr of w.tracks) if (!tr.follower) drawKo(ctx, tr, frame, blast, sx, sy, s);

  const placed: [number, number, number, number][] = [];
  ctx.textAlign = "center";
  for (const tag of tags) {
    ctx.font = "700 10px system-ui, sans-serif";
    const tw = Math.max(24, tag.text ? ctx.measureText(tag.text).width + 8 : 0);
    const h = tag.text ? 26 : 13;
    let bottom = tag.top + 3;
    // Up a row at a time while it would sit on a label already drawn.
    for (let tries = 0; tries < 4 && placed.some(([l, t, r, b]) => tag.x - tw / 2 < r && tag.x + tw / 2 > l && bottom - h < b && bottom > t); tries++) bottom -= h + 2;
    placed.push([tag.x - tw / 2, bottom - h, tag.x + tw / 2, bottom]);
    ctx.fillStyle = tag.ink;
    ctx.font = "900 11px system-ui, sans-serif";
    ctx.fillText(`P${tag.port}`, tag.x, bottom - (tag.text ? 15 : 3));
    if (tag.text) {
      ctx.font = "700 10px system-ui, sans-serif";
      ctx.fillStyle = "rgba(8,6,30,0.8)";
      ctx.fillRect(tag.x - tw / 2, bottom - 12, tw, 13);
      ctx.fillStyle = "#f0f2ff";
      ctx.fillText(tag.text, tag.x, bottom - 2);
    }
  }

  // The clock: in the game's own digits with its hundredths (round 1050), or as text until they load.
  const clock = clockText(w.clockStart, frame + w.firstFrame);
  if (clock && !drawMeleeClock(ctx, w.clockStart, frame + w.firstFrame, W / 2, 6, small ? 17 : 21)) {
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(240,242,255,0.9)";
    ctx.font = "900 16px system-ui, sans-serif";
    ctx.fillText(clock, W / 2, 22);
  }

  const people = w.tracks.filter((tr) => !tr.follower);
  const slot = W / Math.max(1, people.length);
  if (opts.inputs) {
    // Smaller when four players share a narrow screen (a controller is about 150 pixels wide).
    const k = Math.min(1, slot / 150);
    ctx.fillStyle = "rgba(8,6,30,0.85)";
    ctx.fillRect(0, viewH, W, 56);
    people.forEach((tr, i) => {
      ctx.save();
      ctx.translate(slot * i + slot / 2, viewH + 28);
      ctx.scale(k, k);
      drawController(ctx, tr, frame, 0, 0, PORT_INK[colourOf(tr)]);
      ctx.restore();
    });
  }
  if (opts.hud) {
    // The game's HUD (round 1045, lib/meleeHud.ts): stock icons in the player's costume, the damage in the game's
    // digits and colour, the name; over a soft shade so it reads on any stage.
    const y0 = H - 56;
    const shade = ctx.createLinearGradient(0, y0 - 8, 0, H);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, y0 - 8, W, H - y0 + 8);
    drawMeleeHud(
      ctx,
      people.map((tr) => ({ name: tr.name, percent: tr.percent[frame], stocks: tr.stocks[frame], present: !!tr.present[frame], external: tr.character, kind: tr.kind[frame], costume: tr.costume, ink: PORT_INK[colourOf(tr)], out: tr.state[frame] <= 10, ...hudMotion(tr, frame) })),
      W,
      y0,
    );
  }
  return now;
}

/**
 * The game's item numbers (Slippi's item typeId: decomp it/forward.h, counted from Mario's fireball at 48) for the
 * projectiles drawn in their own look (checked against Matthew's replays: pills 49, lasers 54, the blaster 74). Things
 * that are part of a move (the blasters, held needles, the capes, Fox's illusion, Sheik's vanish) aren't drawn.
 */
const ITEM = {
  marioFire: 48, pill: 49, cutter: 50, foxLaser: 54, falcoLaser: 55, illusion: 56, falcoIllusion: 57, bomb: 58, yBomb: 59, boomerang: 60, yBoomerang: 61, arrow: 64,
  fireArrow: 65, pkFire: 66, pkFirePillar: 67, pkFlash: 68, pkThunder: 69, pkTrail: [70, 71, 72, 73], foxBlaster: 74, falcoBlaster: 75, needle: 79, needleHeld: 80, thunder: [81, 82], marioCape: 83, drSheet: 84, vanish: 85, egg: 86, star: 88, jolt: [89, 90, 91, 92],
  samusBomb: 93, charge: 94, missile: 95, turnip: 99, flame: 100, luigiFire: 105, ice: 106, din: 108, dinBlast: 109, shadowBall: 112, sausage: 122,
  // Yoshi's Story's Shy Guys (decomp It_Kind_Heiho, round 1052).
  shyGuy: 210,
} as const;
const HIDDEN: Set<number> = new Set([ITEM.illusion, ITEM.foxBlaster, ITEM.falcoBlaster, ITEM.needleHeld, ITEM.marioCape, ITEM.drSheet, ITEM.vanish,
  // Round 1052: Falco's illusion; held or worn pieces of a move: Yoshi's egg lay (87), Samus's grapple (96), Sheik's chain
  // (97), Ness's bat and yo-yo (101, 102), Peach's parasol and Toad (103, 104), the Ice Climbers' rope (113), Game &
  // Watch's tools (114-121, 124; not the sausages, 122) and Young Link's milk (123).
  ITEM.falcoIllusion, 87, 96, 97, 101, 102, 103, 104, 113, 114, 115, 116, 117, 118, 119, 120, 121, 123, 124]);

/** A Shy Guy flying past on Yoshi's Story: red body, white mask, propeller on top. Drawn by hand. */
function drawShyGuy(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, vx: number, frame: number) {
  const dir = vx < 0 ? -1 : 1;
  ctx.fillStyle = "#d8262c";
  ctx.beginPath();
  ctx.ellipse(x, y, 3.2 * s, 3.8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f6f2ea";
  ctx.beginPath();
  ctx.ellipse(x + dir * 1.1 * s, y - 0.6 * s, 2 * s, 2.3 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111111";
  for (const ex of [0.4, 1.8]) {
    ctx.beginPath();
    ctx.ellipse(x + dir * ex * s, y - 1.2 * s, 0.35 * s, 0.6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // The propeller, spinning.
  const spin = Math.abs(Math.cos(frame * 0.9));
  ctx.strokeStyle = "#f2c230";
  ctx.lineWidth = Math.max(1.5, 0.8 * s);
  ctx.beginPath();
  ctx.moveTo(x - 3.5 * s * spin, y - 4.8 * s);
  ctx.lineTo(x + 3.5 * s * spin, y - 4.8 * s);
  ctx.stroke();
}

/** One item or projectile at (x, y) on the canvas, `s` pixels a game unit. */
function drawItem(ctx: CanvasRenderingContext2D, it: WatchItem, x: number, y: number, s: number, frame: number) {
  if (HIDDEN.has(it.type)) return;
  const speed = Math.hypot(it.vx, it.vy);
  const ang = speed > 0.01 ? Math.atan2(-it.vy, it.vx) : 0;
  const ball = (r: number, inner: string, outer: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, inner);
    g.addColorStop(0.6, outer);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  // A streak along its path: `len` units back from its point.
  const streak = (len: number, width: number, colour: string, core: string) => {
    const bx = x - Math.cos(ang) * len * s;
    const by = y - Math.sin(ang) * len * s;
    ctx.lineCap = "round";
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(2, width * s);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.strokeStyle = core;
    ctx.lineWidth = Math.max(1, width * 0.4 * s);
    ctx.stroke();
  };
  ctx.save();
  switch (it.type) {
    case ITEM.foxLaser:
      streak(Math.min(24, speed * 3), 1.4, "rgba(255,60,60,0.85)", "#ffd0d0");
      break;
    case ITEM.falcoLaser:
      streak(Math.min(30, speed * 3.5), 1.8, "rgba(255,60,60,0.85)", "#ffd0d0");
      break;
    case ITEM.needle:
      streak(5, 0.5, "rgba(230,235,255,0.95)", "#ffffff");
      break;
    case ITEM.arrow:
      streak(9, 0.6, "rgba(150,110,60,0.95)", "#e8d8b0");
      break;
    case ITEM.fireArrow:
      streak(9, 0.9, "rgba(255,120,30,0.9)", "#ffe08a");
      break;
    case ITEM.charge:
      ball((2 + it.charge * 5.5) * s, "#fffbe0", "rgba(255,170,40,0.9)");
      break;
    case ITEM.shadowBall:
      ball((2 + it.charge * 5) * s, "#e8d8ff", "rgba(90,40,150,0.9)");
      break;
    case ITEM.missile:
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.fillStyle = "#9aa58a";
      ctx.fillRect(-3 * s, -0.9 * s, 6 * s, 1.8 * s);
      ctx.fillStyle = "rgba(255,150,40,0.9)";
      ctx.fillRect(-4.5 * s, -0.6 * s, 1.6 * s, 1.2 * s);
      break;
    case ITEM.marioFire:
    case ITEM.pkFire:
    case ITEM.flame:
    case ITEM.din:
      ball(3 * s, "#fff2b0", "rgba(255,110,30,0.9)");
      break;
    case ITEM.pkFirePillar: {
      // PK Fire's pillar: a flickering column of flame.
      const flick = 1 + 0.15 * Math.sin(frame * 1.7);
      const g = ctx.createLinearGradient(x, y + 4 * s, x, y - 12 * s * flick);
      g.addColorStop(0, "rgba(255,90,20,0.9)");
      g.addColorStop(0.5, "rgba(255,200,60,0.85)");
      g.addColorStop(1, "rgba(255,240,180,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y - 3 * s, 4 * s, 8 * s * flick, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case ITEM.pkFlash:
      ball((3 + Math.min(1, it.charge) * 5) * s, "#f0ffe0", "rgba(90,220,90,0.9)");
      break;
    case ITEM.dinBlast:
      ball(7 * s, "#fff6c8", "rgba(255,120,30,0.85)");
      break;
    case ITEM.sausage:
      ctx.translate(x, y);
      ctx.rotate(frame * 0.3);
      ctx.fillStyle = "#3a3a3a";
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.8 * s, 1.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case ITEM.shyGuy:
      drawShyGuy(ctx, x, y, s, it.vx, frame);
      break;
    case ITEM.luigiFire:
      ball(3 * s, "#e8ffd0", "rgba(60,200,60,0.9)");
      break;
    case ITEM.pkThunder:
      ball(3.5 * s, "#ffffff", "rgba(120,220,255,0.9)");
      break;
    case ITEM.pill:
      ctx.translate(x, y);
      ctx.rotate(frame * 0.4);
      ctx.fillStyle = "#ff4a4a";
      ctx.fillRect(-2.2 * s, -1.1 * s, 2.2 * s, 2.2 * s);
      ctx.fillStyle = "#ffe14a";
      ctx.fillRect(0, -1.1 * s, 2.2 * s, 2.2 * s);
      break;
    case ITEM.turnip:
      ctx.fillStyle = "#f4f0e6";
      ctx.beginPath();
      ctx.ellipse(x, y, 2.6 * s, 2.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#4cbb3a";
      ctx.beginPath();
      ctx.ellipse(x, y - 2.8 * s, 1.1 * s, 1.8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case ITEM.egg:
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(x, y, 2.6 * s, 3.1 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3fbf4a";
      for (const [dx, dy] of [[-1, -1], [1.1, 0.3], [-0.4, 1.4]]) {
        ctx.beginPath();
        ctx.arc(x + dx * s, y + dy * s, 0.7 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case ITEM.star:
      ctx.fillStyle = "#ffe14a";
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 + frame * 0.2;
        const rr = (k % 2 ? 1.2 : 3) * s;
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.fill();
      break;
    case ITEM.ice:
      ctx.fillStyle = "rgba(190,235,255,0.9)";
      ctx.strokeStyle = "#ffffff";
      ctx.fillRect(x - 2 * s, y - 2 * s, 4 * s, 4 * s);
      ctx.strokeRect(x - 2 * s, y - 2 * s, 4 * s, 4 * s);
      break;
    case ITEM.bomb:
    case ITEM.yBomb:
    case ITEM.samusBomb:
      ball(2.6 * s, it.type === ITEM.samusBomb ? "#fff2b0" : "#6a78c8", it.type === ITEM.samusBomb ? "rgba(255,150,40,0.9)" : "rgba(30,40,110,0.95)");
      break;
    case ITEM.boomerang:
    case ITEM.yBoomerang:
      ctx.translate(x, y);
      ctx.rotate(frame * 0.6);
      ctx.strokeStyle = "#a87a3c";
      ctx.lineWidth = Math.max(2, 1 * s);
      ctx.beginPath();
      ctx.arc(0, 0, 2.5 * s, -0.4, Math.PI + 0.4);
      ctx.stroke();
      break;
    case ITEM.cutter:
      ctx.strokeStyle = "rgba(255,230,90,0.95)";
      ctx.lineWidth = Math.max(2, 1.2 * s);
      ctx.beginPath();
      ctx.arc(x, y, 4 * s, -1.2, 1.2);
      ctx.stroke();
      break;
    default:
      if ((ITEM.jolt as readonly number[]).includes(it.type)) ball(3 * s, "#ffffff", "rgba(255,230,60,0.9)");
      else if ((ITEM.thunder as readonly number[]).includes(it.type)) streak(14, 1.6, "rgba(255,230,60,0.85)", "#ffffff");
      // PK Thunder's tail: smaller, fainter balls behind its head.
      else if ((ITEM.pkTrail as readonly number[]).includes(it.type)) ball((3.2 - 0.5 * (it.type - 70)) * s, "rgba(255,255,255,0.8)", `rgba(120,220,255,${0.75 - 0.15 * (it.type - 70)})`);
      else {
        ctx.fillStyle = "#ffd447";
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2.5, 1.6 * s), 0, Math.PI * 2);
        ctx.fill();
      }
  }
  ctx.restore();
}

/**
 * The HUD's damage motion on a frame (round 1056, ifstatus.c): the last hit within 9 frames (the damage, in whole
 * percent, went up) for the digits' shake; a stock lost within 90 frames, with the damage they had, for the digits
 * flying off.
 */
function hudMotion(tr: Track, frame: number): Pick<HudPlayer, "shake" | "ko" | "seed"> {
  let shake: HudPlayer["shake"] = null;
  for (let j = frame; j > 0 && frame - j <= 8; j--) {
    const d = Math.floor(tr.percent[j]) - Math.floor(tr.percent[j - 1]);
    if (d > 0 && tr.present[j] && tr.present[j - 1]) {
      shake = { age: frame - j, damage: d };
      break;
    }
  }
  let ko: HudPlayer["ko"] = null;
  for (let j = frame; j > 0 && frame - j < 90; j--) {
    if (tr.stocks[j] < tr.stocks[j - 1]) {
      let k = j - 1;
      while (k > 0 && !tr.present[k]) k--;
      ko = { age: frame - j, percent: tr.percent[k] };
      break;
    }
  }
  // Fixed for one hit or one KO, so a frame looks the same however it's reached.
  const at = ko ? frame - ko.age : shake ? frame - shake.age : 0;
  return { shake, ko, seed: tr.port * 7919 + at };
}

/** The Arcade's hit colours (MoveReplay.tsx), one a hit, so a hitbox reads the same in both; a grab's are purple. */
const HIT_COLORS = ["#ff5a4f", "#ffd447", "#5ad1ff", "#7dff9a", "#c58bff", "#ffa040"];
type Boxes = { x: number; y: number; facing: number; on: number[][]; grab: boolean };
/**
 * Hitboxes (round 1093, Matthew: "we should at least have hitbox visuals"), from the moves' own scripts on the disc
 * (build-replay.mjs actionHits): as the game tests them, a ball on the frame one is made and after that a capsule from
 * where it was last frame (ftcoll.c), so a fast swing covers what it passed through.
 */
function drawHitboxes(ctx: CanvasRenderingContext2D, all: Boxes[], sx: (x: number) => number, sy: (y: number) => number, s: number) {
  for (const b of all) {
    for (const [x, y, r, hit, px, py] of b.on) {
      // The hit number (its colour) is the field's last three digits; above them, the element (round 1121).
      const color = b.grab ? "#c58bff" : HIT_COLORS[(hit % 1000) % HIT_COLORS.length];
      const R = Math.max(2, r * s);
      const cx = sx(b.x + x * b.facing);
      const cy = sy(b.y + y);
      ctx.beginPath();
      if (px === undefined || py === undefined) ctx.arc(cx, cy, R, 0, Math.PI * 2);
      else {
        const bx = sx(b.x + px * b.facing);
        const by = sy(b.y + py);
        const a = Math.atan2(cy - by, cx - bx);
        ctx.arc(cx, cy, R, a - Math.PI / 2, a + Math.PI / 2);
        ctx.arc(bx, by, R, a + Math.PI / 2, a + (Math.PI * 3) / 2);
        ctx.closePath();
      }
      ctx.fillStyle = `${color}66`;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
}

/** Being hit: the shared damage action states (DamageHi1 to DamageFlyRoll, 75-91). */
const isDamage = (state: number) => state >= 75 && state <= 91;
const hexRgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

/**
 * A hit: a white-and-gold burst at the body for the hit's hitlag (the freeze), from the frame it lands. How big
 * follows the damage it did. Drawn by hand, not the game's own effect pictures.
 */
/**
 * The game's hit spark (round 1112), from the disc: a hit is a frame on which the character's percent went up. The spark
 * is drawn where the hit met them, as near as the replay tells: the attacker's hitbox (as the Hitboxes switch shows it)
 * nearest the body, at its edge toward the body, else the body's middle. Its size comes from the damage, and a hit
 * launching at 5.4 or more (knockback 180: ftCommonData +0x3F0) gets the strong one. Fire, electric and slash hits get
 * their own (round 1122, from the hitbox's element in the hit lists). True when the game's pictures did the drawing.
 */
function drawDiscHitSpark(ctx: CanvasRenderingContext2D, tr: Track, shown: Track[], figures: Record<number, ReplayFigures | null>, frame: number, sx: (x: number) => number, sy: (y: number) => number, s: number): boolean {
  let h = -1;
  for (let i = frame; i > 0 && frame - i <= 30; i--) {
    if (tr.present[i] && tr.present[i - 1] && tr.percent[i] > tr.percent[i - 1] + 0.01) {
      h = i;
      break;
    }
  }
  if (h < 0) return false;
  const dealt = tr.percent[h] - tr.percent[h - 1];
  let launch = 0;
  for (let i = h; i < Math.min(tr.launch.length, h + 30); i++) launch = Math.max(launch, tr.launch[i]);
  const strong = launch / 0.03 >= 180;
  const body: [number, number] = [tr.x[h], tr.y[h] + 8];
  let at = body;
  let best = Infinity;
  let element = 0;
  for (const a of shown) {
    if (a === tr || !a.present[h]) continue;
    const f = figures[a.kind[h]] ?? null;
    for (const i of [h, h - 1]) {
      const pick = figureFrame(f, a.state[i], a.counter[i]);
      const on = pick && f?.hits?.[pick.anim]?.find(([fr]) => fr === pick.frame)?.[1];
      // The game lets the lowest-numbered of a move's hitboxes that touches win (the lists are in that order), so any
      // hitbox reaching the body (within REACH of its middle, standing in for the hurtboxes) beats a nearer later one.
      const REACH = 6;
      for (const [k, [x, y, r, hitField, px, py]] of (on ?? []).entries()) {
        const c: [number, number] = [a.x[i] + x * a.facing[i], a.y[i] + y];
        let q = c;
        if (px !== undefined && py !== undefined) {
          const b: [number, number] = [a.x[i] + px * a.facing[i], a.y[i] + py];
          const vx = c[0] - b[0];
          const vy = c[1] - b[1];
          const t = Math.max(0, Math.min(1, ((body[0] - b[0]) * vx + (body[1] - b[1]) * vy) / (vx * vx + vy * vy || 1)));
          q = [b[0] + vx * t, b[1] + vy * t];
        }
        const d = Math.hypot(body[0] - q[0], body[1] - q[1]);
        const score = d - r <= REACH ? -1000 + k : d - r;
        if (score < best) {
          best = score;
          element = Math.floor((hitField ?? 0) / 1000);
          const k = d > 0 ? Math.min(r, d) / d : 0;
          at = [q[0] + (body[0] - q[0]) * k, q[1] + (body[1] - q[1]) * k];
        }
      }
    }
  }
  // The element's own spark (ftcoll.c hit_effect_ids): fire 1002, electric 1001, slash 1004; others the normal one.
  const kindOf = element === 1 ? "fire" : element === 2 ? "electric" : element === 3 ? "slash" : strong ? "strong" : "normal";
  if (kindOf !== "normal" && kindOf !== "strong" && drawHitEffect(ctx, kindOf, frame - h, { x: sx(at[0]), y: sy(at[1]), s, scale: 1 })) return true;
  // (Which hits get the rare spark isn't in a replay: one in 8, the same ones every time it's watched.)
  return drawHitEffect(ctx, strong ? "strong" : (h * 5 + tr.port) % 8 === 0 ? "rare" : "normal", frame - h, { x: sx(at[0]), y: sy(at[1]), s, scale: strong ? 1 : Math.max(0.3, Math.min(1.5, 0.04 * dealt + 0.3)) });
}

function drawHitSpark(ctx: CanvasRenderingContext2D, tr: Track, frame: number, sx: (x: number) => number, sy: (y: number) => number, s: number) {
  if (!tr.hitlag[frame] || !isDamage(tr.state[frame])) return;
  let start = frame;
  while (start > 0 && tr.hitlag[start - 1] > 0 && frame - start < 25) start--;
  const total = tr.hitlag[start] || 1;
  const t = (frame - start) / total;
  const dealt = Math.max(1, tr.percent[start] - (start > 0 ? tr.percent[start - 1] : 0));
  const size = (3.5 + Math.min(6, dealt * 0.3)) * s * (1 - t * 0.4);
  const cx = sx(tr.x[frame]);
  const cy = sy(tr.y[frame] + 8);
  ctx.save();
  // Light added over the character, fading through the freeze.
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.75 * (1 - t * 0.8);
  ctx.translate(cx, cy);
  ctx.rotate(start * 0.7);
  ctx.fillStyle = "#ffe27a";
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const rr = k % 2 ? size * 0.35 : size;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * A KO: for a second after a stock is lost past the blast lines, a burst of the player's colour bursts from where they
 * went out, pointing back toward the stage, as the game's KO blast does. Drawn by hand.
 */
function drawKo(ctx: CanvasRenderingContext2D, tr: Track, frame: number, blast: { left: number; right: number; top: number; bottom: number }, sx: (x: number) => number, sy: (y: number) => number, s: number) {
  let at = -1;
  for (let i = frame; i > 0 && frame - i < 60; i--) {
    if (tr.stocks[i] < tr.stocks[i - 1]) {
      at = i;
      break;
    }
  }
  if (at < 0) return;
  // Where they went out: their last place in play, pulled onto the blast lines.
  let j = at - 1;
  while (j > 0 && !tr.present[j]) j--;
  const ox = Math.max(blast.left, Math.min(blast.right, tr.x[j]));
  const oy = Math.max(blast.bottom, Math.min(blast.top, tr.y[j]));
  const t = (frame - at) / 60;
  const [r, g, b] = hexRgb(PORT_INK[colourOf(tr)]);
  const ang = Math.atan2(-(0 - oy), 0 - ox); // toward the middle of the stage, on screen
  const len = (110 + 60 * t) * s;
  const wide = 0.32 * (1 - t * 0.5);
  const px = sx(ox);
  const py = sy(oy);
  ctx.save();
  ctx.globalAlpha = 1 - t;
  const grad = ctx.createRadialGradient(px, py, 0, px, py, len);
  grad.addColorStop(0, "rgba(255,255,255,0.95)");
  grad.addColorStop(0.25, `rgba(${r},${g},${b},0.85)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.arc(px, py, len, ang - wide, ang + wide);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** One player's controller on a frame, centred at (cx, cy): stick, C-stick, trigger and the main buttons. */
function drawController(ctx: CanvasRenderingContext2D, tr: Track, i: number, cx: number, cy: number, ink: string) {
  const r = 20;
  // The stick's octagon gate and where the stick is.
  const gate = (x: number, y: number, rr: number, colour: string) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      ctx[k ? "lineTo" : "moveTo"](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.stroke();
  };
  const left = cx - 46;
  gate(left, cy, r, "rgba(220,228,255,0.45)");
  ctx.fillStyle = "#e8ecff";
  ctx.beginPath();
  ctx.arc(left + (tr.jx[i] / 100) * r, cy - (tr.jy[i] / 100) * r, 5, 0, Math.PI * 2);
  ctx.fill();
  const c = cx + 2;
  gate(c, cy, 14, "rgba(255,212,71,0.5)");
  ctx.fillStyle = "#ffd447";
  ctx.beginPath();
  ctx.arc(c + (tr.cx[i] / 100) * 14, cy - (tr.cy[i] / 100) * 14, 4, 0, Math.PI * 2);
  ctx.fill();
  // Buttons: A (green), B (red), X and Y (grey), Z (purple), lit when pressed.
  const b = tr.btn[i];
  const button = (x: number, y: number, rr: number, on: boolean, colour: string, label: string) => {
    ctx.fillStyle = on ? colour : "rgba(220,228,255,0.12)";
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = on ? "#0a0c1e" : colour;
    ctx.font = "800 8px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, x, y + 3);
  };
  const bx = cx + 38;
  button(bx, cy + 2, 7, !!(b & BUTTONS.a), "#4fd46b", "A");
  button(bx - 13, cy + 10, 5, !!(b & BUTTONS.b), "#ff5a4f", "B");
  button(bx + 13, cy - 3, 5, !!(b & BUTTONS.x), "#c9c3ff", "X");
  button(bx - 2, cy - 12, 5, !!(b & BUTTONS.y), "#c9c3ff", "Y");
  button(bx + 16, cy - 16, 4.5, !!(b & BUTTONS.z), "#a77bff", "Z");
  // The trigger: a bar that fills as it's pressed; full and bright on a click (L or R).
  const tx = cx + 56;
  ctx.strokeStyle = ink;
  ctx.strokeRect(tx, cy - 16, 6, 32);
  const press = b & (BUTTONS.l | BUTTONS.r) ? 1 : tr.trig[i] / 100;
  ctx.fillStyle = b & (BUTTONS.l | BUTTONS.r) ? ink : `${ink}99`;
  ctx.fillRect(tx, cy + 16 - 32 * press, 6, 32 * press);
}
