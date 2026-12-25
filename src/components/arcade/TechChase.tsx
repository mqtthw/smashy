"use client";
// The tech-chase trainer, drawn with plain shapes on a canvas and counted in Melee's frames (round 949; the
// frame data and what is simplified are at the top of lib/techChase.ts). Fox falls, and on landing he techs in
// place, techs left or right, or misses the tech and bounces. You are Marth: A / D chase, S goes back to the
// middle, Space grabs (out on frames 7-8), W hits (Marth: his jab, out on 4-7). A grab only works on a standing,
// vulnerable Fox; on the floor he has to be hit. After a missed tech he gets up with a roll or a getup attack,
// which hits you if you're standing on him. Colours say what he is: flashing white = intangible, blue = open,
// purple = on the floor (hit, don't grab), green = got away. Three lives; the best score is kept in the browser.
import Icon from "@/components/ui/Icon";
import GameStage, { GameOptions } from "@/components/arcade/GameStage";
import { useCallback, useEffect, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { Confetti, Picker, Stocks } from "@/components/arcade/ArcadeBits";
import { showToast } from "@/components/ui/Toaster";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";
import { SITUATIONS, tally, type Tally, CC_FREEZE, CC_LOCK, DRILLS, FALL_FRAMES, FPS, POINTS, START_LIVES, busy, ccMaxPercent, foxAt, framesAt, judgeFrame, moveFrame, moveSlot, newScript, openFrames, revealFrame, striking, type Action, type Drill, type Move, type Outcome, type PhaseName, type Script, type Slot, type Whiff } from "@/lib/techChase";
import { CHASERS, CHASER_MOVES, TECH_VICTIMS, type Chaser, type TechVictim } from "@/lib/techChase.data";
import { characterName } from "@/lib/characters";
import { stockIconUrl } from "@/lib/mainBadge";
import { cssTile } from "@/lib/cssTile";
import { loadOutlines, outlinePath, paintFigure, type Outlines, lessMotion, loopFrame } from "@/lib/outlines";
import { useStoredState } from "@/lib/useStoredState";
import { padEdges } from "@/lib/gamepad";
import { usePad } from "@/components/arcade/usePad";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { watchShown } from "@/lib/frameLoop";
import { sharpen } from "@/lib/sharpCanvas";

const W = 640;
const H = 280;
const GROUND = 214;
const slotX = (s: number) => W / 2 + s * 190;
const RESULT_MS = 1500;
const PHASE: Record<PhaseName, MessageKey> = { tech: "history.arcade.tech.p.tech", techRoll: "history.arcade.tech.p.techRoll", bounce: "history.arcade.tech.p.bounce", lying: "history.arcade.tech.p.lying", getupRoll: "history.arcade.tech.p.getupRoll", getupAttack: "history.arcade.tech.p.getupAttack", getupStand: "history.arcade.tech.p.getupStand" };
const DRILL_LABEL: Record<Drill, MessageKey> = { all: "history.arcade.tech.d.all", techs: "history.arcade.tech.d.techs", missed: "history.arcade.tech.d.missed", getupAttack: "history.arcade.tech.d.getupAttack" };
const WHIFF: Record<Exclude<Whiff, null>, MessageKey> = { intangible: "history.arcade.tech.w.intangible", downed: "history.arcade.tech.w.downed", wrongSpot: "history.arcade.tech.w.wrongSpot" };

type Game = {
  phase: "idle" | "round" | "result" | "over";
  script: Script | null;
  landAt: number; // when he lands (ms)
  speed: number;
  slot: Slot;
  px: number;
  action: Action;
  done: number; // the last frame judged
  frozen: number; // the frame the round ended on
  resultAt: number;
  outcome: Outcome;
  whiff: Whiff;
  points: number;
  punishes: number;
  lives: number;
  victim: TechVictim;
  player: Chaser; // who chases (round 974)
  // Crouch canceling (round 1023): the crouch button held, the player's percent (back to 0 with each life lost),
  // the getup attack hit already taken this round, the frame they can act again, and the opponent's freeze.
  crouch: boolean;
  percent: number;
  used: number;
  lockUntil: number;
  freezeUntil: number;
  // Practice settings (round 1031): what the opponent is limited to, and whether colours show when he can be hit.
  drill: Drill;
  hints: boolean;
  // Reaction time (round 1031): the frame of the first input after his choice could be seen, and each punish's.
  reactAt: number | null;
  reactions: number[];
  // Round 1357: punished and seen, by what he did.
  tally: Tally;
};
const fresh = (speed: number, victim: TechVictim = "fox", player: Chaser = "marth", drill: Drill = "all", hints = true): Game => ({ victim, player, drill, hints, reactAt: null, reactions: [], tally: {}, phase: "idle", script: null, landAt: 0, speed, slot: 0, px: slotX(0), action: null, done: 0, frozen: 0, resultAt: 0, outcome: null, whiff: null, points: 0, punishes: 0, lives: START_LIVES, crouch: false, percent: 0, used: -1, lockUntil: 0, freezeUntil: 0 });
// The characters' outlines (round 973, Matthew: "the outline has to be accurate to the animation because the point
// is to help players recognize the visual cues of each characters tech animations"): lib/outlines.ts since round 976.
const figure = (o: Outlines | null | undefined, who: string, state: string, frame: number) => outlinePath(o, who, state, frame, FIG);
/** Pixels a stored quarter unit is drawn at: Fox stands about 70 pixels tall. */
const FIG = 1.05;
type Figures = { who: string; victim: Outlines | null; playerWho: string; player: Outlines | null };
// The move each chaser hits with, by name (round 974).
const HIT_NAME: Record<(typeof CHASER_MOVES)[Chaser]["move"], MessageKey> = { dtilt: "history.arcade.mv.dtilt", jab: "history.arcade.mv.jab", usmash: "history.arcade.mv.usmash", shine: "history.arcade.mv.shine" };

type Note = { key: MessageKey; values?: Record<string, string | number>; good: boolean };
type Hud = { phase: Game["phase"]; points: number; punishes: number; lives: number; percent: number; note: Note | null; newBest: boolean; reaction: number | null; average: number | null; tally: Tally };

/**
 * On a narrow screen (a phone) the picture shows the middle of the stage, bigger (round 980): x from 70 to 570 and
 * the floor near the bottom, so the characters are a third bigger. The fall in from above starts out of sight.
 */
let narrow = false;
const NARROW = { x: 70, y: 25, k: W / 500 };

function draw(ctx: CanvasRenderingContext2D, g: Game, now: number, figs: Figures) {
  const sharp = sharpen(ctx, W, H);
  ctx.clearRect(0, 0, W, H);
  if (narrow) ctx.setTransform(sharp * NARROW.k, 0, 0, sharp * NARROW.k, -NARROW.x * NARROW.k * sharp, -NARROW.y * NARROW.k * sharp);
  ctx.fillStyle = "rgba(190,200,255,0.10)";
  ctx.fillRect(40, GROUND, W - 80, 10);
  ctx.fillStyle = "rgba(190,200,255,0.35)";
  ctx.fillRect(40, GROUND, W - 80, 2);
  for (const s of [-1, 0, 1]) {
    ctx.fillStyle = s === g.slot && g.phase !== "idle" ? "#ffd447" : "rgba(190,200,255,0.4)";
    ctx.beginPath();
    ctx.moveTo(slotX(s) - 16, GROUND + 22);
    ctx.lineTo(slotX(s) + 16, GROUND + 22);
    ctx.lineTo(slotX(s), GROUND + 12);
    ctx.fill();
  }
  const f = g.phase === "round" ? Math.max(g.done, framesAt(now - g.landAt, g.speed) + 1) : g.frozen;

  // Fox.
  let dx = slotX(0);
  let lying = 0;
  let lift = 0;
  let color = "#ff6b5e";
  let cue: "no" | "go" | "down" | null = null;
  let rolling = false;
  let hitting = false;
  // The game's own state and frame on this frame (round 973), for the outline.
  let state = "Wait";
  let sf = 1;
  let figLift = 0;
  if (g.script && g.phase !== "idle") {
    if (f < 1) {
      const p = 1 + (f - 1) / FALL_FRAMES; // 0 at the top of the fall, 1 on landing
      lift = (1 - p * p) * 130;
      lying = 0.5;
      state = "DamageFall";
      figLift = lift;
    } else {
      const fox = foxAt(g.script, f);
      const name = fox.phase?.name;
      dx = slotX(fox.spot);
      const face = g.script.face === "down" ? "D" : "U";
      const p = fox.phase;
      if (fox.free) color = "#7dff9a";
      else if (p) {
        sf = fox.frame;
        state =
          p.name === "tech" ? "Passive"
          : p.name === "techRoll" ? (p.to === 1 ? "PassiveStandF" : "PassiveStandB")
          : p.name === "bounce" ? `DownBound${face}`
          : p.name === "lying" ? `DownWait${face}`
          : p.name === "getupStand" ? `DownStand${face}`
          : p.name === "getupAttack" ? `DownAttack${face}`
          : p.to === 1 ? `DownFoward${face}` : `DownBack${face}`;
        if (p.name === "lying") sf = ((fox.frame - 1) % 40) + 1;
      }
      if (!fox.free) {
        color = !fox.vulnerable ? (lessMotion() || Math.floor(f / 2) % 2 ? "#ffffff" : "#ffd0c8") : fox.downed ? "#c58bff" : "#5ad1ff";
        cue = !fox.vulnerable ? "no" : fox.downed ? "down" : "go";
        if (name === "techRoll" || name === "getupRoll") {
          rolling = fox.progress < 0.75;
          const path = fox.phase!.path;
          // Along the roll as the game's animation travels (round 973), or evenly when there's no path.
          const along = path ? path[Math.max(0, Math.min(path.length - 1, fox.frame - 1))] : Math.min(1, fox.progress / 0.75);
          dx = slotX(fox.from) + (slotX(fox.phase!.to!) - slotX(fox.from)) * along;
        } else if (name === "bounce") {
          lying = 1;
          lift = Math.sin(fox.progress * Math.PI) * 16;
        } else if (name === "lying") lying = 1;
        else if (name === "tech" || name === "getupAttack" || name === "getupStand") lying = Math.max(0, 1 - fox.progress * (name === "getupAttack" ? 3 : 1.6));
        hitting = fox.hitting;
        if (name === "getupAttack" && !fox.vulnerable && !hitting) color = lessMotion() || Math.floor(f / 2) % 2 ? "#ffffff" : "#ffb060";
      }
    }
    if (g.phase !== "round" && g.outcome?.kind === "grab") {
      color = "#ffd447";
      lift = 26;
      lying = 0;
      rolling = false;
      state = "CaptureWaitHi";
      sf = 1;
    } else if (g.phase !== "round" && g.outcome?.kind === "hit") {
      color = "#ffd447";
      lift = 40;
      rolling = false;
      state = "DamageFlyN";
      sf = 1;
      figLift = 40;
    }
  }
  // Colour hints off (round 1031): one colour all round, and his getup attack isn't marked; the animation is the cue,
  // as in the game. The result (grab, hit) still shows in gold.
  if (!g.hints && g.phase === "round") {
    color = "#ff6b5e";
    hitting = false;
  }
  if (!g.hints || g.phase !== "round") cue = null;
  // Standing: his idle loop (round 1036).
  if (state === "Wait") sf = loopFrame(figs.victim, "Wait");
  const fig = figure(figs.victim, figs.who, state, sf);
  ctx.save();
  ctx.translate(dx, GROUND - (fig ? figLift : lift));
  if (fig) {
    // As the game draws them on this frame (round 1041: painted from the game, rimmed in the hint colour); outlined
    // in red while their getup attack is hitting.
    paintFigure(ctx, figs.victim, figs.who, state, sf, FIG, color);
    if (hitting) {
      ctx.strokeStyle = "#ff5a4f";
      ctx.lineWidth = 3;
      ctx.stroke(fig);
    }
  } else if (rolling) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -22, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -22, 13, now / 70, now / 70 + 4);
    ctx.stroke();
  } else {
    ctx.translate(0, -18 - (1 - lying) * 22);
    ctx.rotate((lying * Math.PI) / 2);
    ctx.fillStyle = color;
    ctx.fillRect(-16, -22, 32, 44);
    ctx.beginPath();
    ctx.arc(0, -30, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // round 1368: the same hint as a shape over their head, for anyone who can't tell the colors apart: a barred ring
  // while they can't be hit, a triangle pointing down at them when a grab works, a diamond when they must be hit.
  if (cue) {
    const cy = GROUND - 104;
    ctx.save();
    ctx.translate(dx, cy);
    ctx.lineWidth = 3;
    ctx.strokeStyle = ctx.fillStyle = cue === "no" ? "#ffffff" : cue === "down" ? "#c58bff" : "#5ad1ff";
    ctx.beginPath();
    if (cue === "no") {
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.moveTo(-5.5, 5.5);
      ctx.lineTo(5.5, -5.5);
      ctx.stroke();
    } else if (cue === "go") {
      ctx.moveTo(-9, -7);
      ctx.lineTo(9, -7);
      ctx.lineTo(0, 8);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.moveTo(0, -9);
      ctx.lineTo(8, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  if (hitting) {
    // His getup attack: a sweep on both sides.
    ctx.strokeStyle = "#ff5a4f";
    ctx.lineWidth = 7;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dx + side * 34, GROUND - 22, 26, side === 1 ? -1.2 : Math.PI - 1.2, side === 1 ? 1.2 : Math.PI + 1.2);
      ctx.stroke();
    }
  }

  // Marth: a gold figure beside his spot. The arm reaches while the grab is out, the blade sweeps low for the tilt.
  const mf = moveFrame(g.action, f);
  const out = g.phase === "round" ? striking(g.action, f) : g.outcome?.kind === "grab" || g.outcome?.kind === "hit";
  const stuck = g.phase === "round" && busy(g.action, f);
  const windup = stuck && g.action && mf < 7 ? mf / 7 : 0;
  ctx.save();
  ctx.translate(g.px - 46, GROUND);
  ctx.fillStyle = g.phase !== "round" && g.outcome?.kind === "gotHit" ? "#ff5a4f" : stuck && !out ? "#b99a2a" : "#ffd447";
  // The chaser's own outline (round 973): their grab and hit on the frame they're on, holding after a grab.
  const gotHit = g.phase !== "round" && g.outcome?.kind === "gotHit";
  const held = g.phase !== "round" && g.outcome?.kind === "grab";
  // Whoever is chasing (round 974): their grab, or the move they hit with.
  const hitState = CHASER_MOVES[g.player].state;
  // Crouching (round 1023): while the button is held, and through the frames after a crouch cancel.
  const crouched = g.phase === "round" && !stuck && (g.crouch || f < g.lockUntil);
  const mState = gotHit ? "DamageFlyN" : g.action && stuck ? (g.action.move === "grab" ? "Catch" : hitState) : held ? "CatchWait" : g.phase !== "round" && g.outcome?.kind === "hit" ? hitState : crouched ? "SquatWait" : "Wait";
  // Standing, crouching and holding him play their idle loops (round 1036).
  const mFrame = mState === "Catch" || mState === hitState ? Math.max(1, mf) : mState === "Wait" || mState === "SquatWait" || mState === "CatchWait" ? loopFrame(figs.player, mState) : 1;
  const mFig = figure(figs.player, figs.playerWho, mState, mFrame);
  if (mFig) {
    ctx.translate(0, gotHit ? -30 : 0);
    paintFigure(ctx, figs.player, figs.playerWho, mState, mFrame, FIG, String(ctx.fillStyle));
    // Falco's shine (round 975): a hexagon where its hitbox is, while he is in it.
    const shine = figs.player?.marks?.shine;
    if (shine && mState === hitState && CHASER_MOVES[g.player].move === "shine") {
      const [sx, sy, sr] = shine.map((v) => v * FIG);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k + Math.PI / 6;
        ctx[k ? "lineTo" : "moveTo"](sx + Math.cos(a) * sr, sy + Math.sin(a) * sr);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(110, 200, 255, 0.45)";
      ctx.fill();
      ctx.strokeStyle = "#e8f8ff";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (crouched) ctx.scale(1, 0.65);
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(14, 0);
  ctx.lineTo(20, -46);
  ctx.lineTo(-8, -46);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(8, -58, 12, 0, Math.PI * 2);
  ctx.fill();
  const move = g.action?.move ?? (g.outcome?.kind === "hit" ? "tilt" : "grab");
  if (move === "tilt" && (out || windup)) {
    ctx.fillStyle = "#e8f4ff";
    ctx.fillRect(14, -12, (out ? 62 : windup * 30), 5);
  } else ctx.fillRect(14, -40, 10 + (out ? 32 : windup * 12), 9);
  ctx.restore();
}

/** After the last life, how long before a key or a controller button starts again. */
const OVER_WAIT_MS = 700;

export default function TechChase() {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [halfStored, setHalf] = useStoredState("arcade.tech.half", "");
  const half = halfStored === "1";
  const [played, setPlayed] = useState(1);
  // Practice settings (round 1031), kept in the browser.
  const [drillStored, setDrill] = useStoredState("arcade.tech.drill", "all");
  const drill: Drill = (DRILLS as string[]).includes(drillStored) ? (drillStored as Drill) : "all";
  const [hintsStored, setHints] = useStoredState("arcade.tech.hints", "1");
  const hints = hintsStored !== "0";
  // Who you chase as (round 974), kept in the browser.
  const [playerStored, setPlayer] = useStoredState("arcade.tech.player", "marth");
  const player: Chaser = (CHASERS as readonly string[]).includes(playerStored) ? (playerStored as Chaser) : "marth";
  const mine = CHASER_MOVES[player];
  const hitName = t(HIT_NAME[mine.move]);
  // Round 1625: remembered in this browser, as the tech chase remembers who you play.
  const [victimStored, setVictim] = useStoredState("arcade.tech.victim", "fox");
  const victim: TechVictim = (TECH_VICTIMS as readonly string[]).includes(victimStored) ? (victimStored as TechVictim) : "fox";
  const game = useRef<Game>(fresh(1));
  // The opponent's and Marth's outlines, fetched when the opponent is picked (round 973).
  const figs = useRef<Figures>({ who: "fox", victim: null, playerWho: "marth", player: null });
  useEffect(() => {
    let live = true;
    Promise.all([loadOutlines(victim), loadOutlines(player)]).then(([v, m]) => {
      if (live) figs.current = { who: victim, victim: v, playerWho: player, player: m };
    });
    return () => {
      live = false;
    };
  }, [victim, player]);
  const [allBestStored, setAllBest] = useStoredState("arcade.tech.best", "0");
  const allBestRef = useRef(0);
  useEffect(() => {
    allBestRef.current = Number(allBestStored) || 0;
  }, [allBestStored]);
  const [bestStored, setBest] = useStoredState(`arcade.tech.best.${player}`, "0");
  const best = Number(bestStored) || 0;
  const bestRef = useRef(best);
  useEffect(() => {
    bestRef.current = best;
  }, [best]);
  const [hud, setHud] = useState<Hud>({ phase: "idle", points: 0, punishes: 0, lives: START_LIVES, percent: 0, note: null, newBest: false, reaction: null, average: null, tally: {} });

  const nextRound = useCallback((now: number) => {
    const g = game.current;
    Object.assign(g, { phase: "round", script: newScript(Math.random, g.victim, g.drill), landAt: now + (FALL_FRAMES * 1000) / FPS / g.speed, slot: 0, action: null, done: 0, outcome: null, whiff: null, used: -1, lockUntil: 0, freezeUntil: 0, reactAt: null });
    setHud((h) => ({ ...h, note: null, reaction: null }));
  }, []);

  // Holding down (round 1023): S or the down arrow, or the ▼ button, held.
  const [crouching, setCrouching] = useState(false);
  const crouch = useCallback((on: boolean) => {
    game.current.crouch = on;
    setCrouching(on);
  }, []);
  // When the last score appeared (round 1625): a grab pressed a moment too late mustn't start a new game over it.
  const overAt = useRef(0);
  const playArea = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const watch = new ResizeObserver(() => {
      narrow = c.clientWidth < 520;
    });
    watch.observe(c);
    return () => watch.disconnect();
  }, []);
  const start = useCallback(() => {
    // On a phone, the picture and the buttons in view together (round 980).
    playArea.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    game.current = fresh(half ? 0.5 : 1, victim, player, drill, hints);
    setPlayed(half ? 0.5 : 1);
    setHud({ phase: "round", points: 0, punishes: 0, lives: START_LIVES, percent: 0, note: null, newBest: false, reaction: null, average: null, tally: {} });
    nextRound(performance.now());
  }, [half, nextRound, victim, player, drill, hints]);

  const act = useCallback(
    (what: "left" | "right" | "centre" | "spotLeft" | "spotRight" | Move) => {
      const g = game.current;
      if (g.phase === "idle" || g.phase === "over") {
        if (what === "grab" && (g.phase === "idle" || performance.now() - overAt.current > OVER_WAIT_MS)) start();
        return;
      }
      if (g.phase !== "round") return;
      const now = performance.now();
      const f = Math.max(g.done, framesAt(now - g.landAt, g.speed) + 1);
      // Mid-move, or still recovering from a crouch cancel (round 1023): nothing else yet.
      if (busy(g.action, f) || f < g.lockUntil || now < g.freezeUntil) return;
      // Holding down: no running. A grab or a hit comes out of the crouch.
      if (g.crouch && what !== "grab" && what !== "tilt") return;
      // The first thing done after his choice showed: when you reacted.
      if (g.reactAt === null && g.script && f >= revealFrame(g.script)) g.reactAt = f;
      if (what === "left") g.slot = moveSlot(g.slot, -1);
      else if (what === "right") g.slot = moveSlot(g.slot, 1);
      else if (what === "centre") g.slot = 0;
      else if (what === "spotLeft") g.slot = -1;
      else if (what === "spotRight") g.slot = 1;
      else g.action = { move: what, since: f, by: g.player };
    },
    [start],
  );

  // A controller (round 1358): the stick steps left and right and crouches, A hits, any other button grabs; any button starts.
  const padOn = usePad((now, was) => {
    const e = padEdges(now, was);
    const p = game.current.phase;
    if (p === "idle" || p === "over") {
      if (e.any) act("grab");
      return;
    }
    if (e.left) act("left");
    if (e.right) act("right");
    if (e.down !== e.wasDown) crouch(e.down);
    if (e.a) act("tilt");
    if (e.other) act("grab");
  });

  // When the page was left by a link: Next keeps it and starts the frame loop again when you come back, so the game waits,
  // as it does for a hidden tab. All the time away used to be judged at once, and a life was gone.
  const leftAt = useRef<number | null>(null);
  const waited = (gone: number) => {
    const g = game.current;
    if (g.phase !== "round") return;
    g.landAt += gone;
    if (g.freezeUntil) g.freezeUntil += gone;
  };
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    if (leftAt.current !== null) waited(performance.now() - leftAt.current);
    // Scrolled out of sight the game keeps counting and judging, but isn't drawn (round 1060).
    const view = watchShown(ctx.canvas);
    let then = performance.now();
    let id = requestAnimationFrame(function frame(now) {
      const g = game.current;
      // The chaser slides to their spot by the clock (round 1060): 40% of the way each 60th of a second, as before on a
      // 60 Hz screen; it used to be per screen refresh, so twice as fast on a 120 Hz phone and slow on a busy one.
      g.px += (slotX(g.slot) - g.px) * (1 - 0.6 ** (Math.min(100, Math.max(0, now - then)) / (1000 / 60)));
      then = now;
      if (g.phase === "round" && g.script) {
        // Judge every game frame since the last screen frame, so a slow screen can't skip the two frames a grab is out.
        const f = now < g.freezeUntil ? g.done : framesAt(now - g.landAt, g.speed) + 1;
        for (let k = Math.max(1, g.done + 1); k <= f && g.phase === "round"; k++) {
          g.done = k;
          const crouching = g.crouch && k >= g.lockUntil && !busy(g.action, k);
          const { outcome, whiff } = judgeFrame(g.script, k, g.slot, g.action, { crouching, percent: g.percent, by: g.player, used: g.used });
          if (outcome?.kind === "cc") {
            // Crouch cancelled (round 1023): the round goes on. He freezes for his hitlag from this frame; the
            // player takes the damage and can act CC_LOCK of his frames after it.
            const frame = 1000 / FPS / g.speed;
            g.freezeUntil = now + CC_FREEZE * frame;
            g.landAt = g.freezeUntil - (k - 1) * frame;
            g.percent += outcome.damage;
            g.used = outcome.window;
            g.lockUntil = k + CC_LOCK;
            setHud((h) => ({ ...h, percent: g.percent, note: { key: "history.arcade.tech.r.cc", values: { p: g.percent }, good: true } }));
            break;
          }
          if (whiff && whiff !== g.whiff) {
            g.whiff = whiff;
            setHud((h) => ({ ...h, note: { key: WHIFF[whiff], good: false } }));
          }
          if (!outcome) continue;
          g.phase = "result";
          g.outcome = outcome;
          g.frozen = k;
          g.resultAt = now;
          let note: Note;
          if (outcome.kind === "grab" || outcome.kind === "hit") {
            g.points += POINTS[outcome.kind];
            g.punishes++;
            if (g.reactAt !== null) g.reactions.push(g.reactAt - revealFrame(g.script));
            const [a, b] = openFrames(g.script.phases.find((p) => p.name === outcome.phase)!);
            note = { key: outcome.kind === "grab" ? "history.arcade.tech.r.grab" : "history.arcade.tech.r.hit", values: { f: outcome.frame, what: outcome.phase, a, b, n: POINTS[outcome.kind], face: g.script.face ?? "" }, good: true };
          } else {
            g.lives--;
            const last = g.script.phases.at(-1)!;
            const hitAt = g.percent + (outcome.kind === "gotHit" ? (outcome.damage ?? 0) : 0);
            g.percent = 0; // a life lost: back to 0%
            note = outcome.kind === "gotHit" ? (outcome.crouched ? { key: "history.arcade.tech.r.ccFailed", values: { p: hitAt }, good: false } : { key: "history.arcade.tech.r.gotHit", good: false }) : { key: "history.arcade.tech.r.escaped", values: { what: last.name, a: openFrames(last)[0], b: openFrames(last)[1], face: g.script.face ?? "" }, good: false };
          }
          const punished = outcome.kind === "grab" || outcome.kind === "hit";
          g.tally = tally(g.tally, g.script, punished);
          const average = g.reactions.length ? Math.round(g.reactions.reduce((x, y) => x + y, 0) / g.reactions.length) : null;
          setHud((h) => ({ ...h, points: g.points, punishes: g.punishes, lives: g.lives, percent: g.percent, note, reaction: punished && g.reactAt !== null ? g.reactAt - revealFrame(g.script!) : null, average }));
        }
      } else if (g.phase === "result" && now - g.resultAt > RESULT_MS) {
        if (g.lives > 0) nextRound(now);
        else {
          g.phase = "over";
          overAt.current = now;
          // The best counts only full speed against everything (a drill is practice).
          // Round 1357: a best for each character you chase as, and the highest of them for the Arcade page.
          const newBest = g.speed === 1 && g.drill === "all" && g.points > bestRef.current;
          if (newBest) setBest(String(g.points));
          if (g.speed === 1 && g.drill === "all" && g.points > allBestRef.current) setAllBest(String(g.points));
          setHud((h) => ({ ...h, phase: "over", newBest, tally: g.tally }));
        }
      }
      if (view.shown) draw(ctx, g, now, figs.current);
      id = requestAnimationFrame(frame);
    });
    return () => {
      leftAt.current = performance.now();
      cancelAnimationFrame(id);
      view.stop();
    };
  }, [nextRound, setBest, setAllBest]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
      const k = e.key.toLowerCase();
      // S or the down arrow, held: crouch (round 1023; it was "back to the middle").
      if (k === "s" || k === "arrowdown") {
        e.preventDefault();
        crouch(true);
        return;
      }
      const what = k === "a" || k === "arrowleft" ? "left" : k === "d" || k === "arrowright" ? "right" : k === "w" || k === "arrowup" ? "tilt" : k === " " ? "grab" : null;
      if (!what) return;
      e.preventDefault(); // Space must not scroll the page or press a focused button
      act(what);
    };
    const offKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "s" || k === "arrowdown") crouch(false);
    };
    const away = () => crouch(false);
    // Round 1349: the round waits while the tab is hidden (coming back used to run all the missed frames at once: he
    // had got away and a life was gone).
    let hiddenAt = 0;
    const onHide = () => {
      if (document.hidden) hiddenAt = performance.now();
      else if (hiddenAt) {
        waited(performance.now() - hiddenAt);
        hiddenAt = 0;
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", offKey);
    window.addEventListener("blur", away);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", offKey);
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [act, crouch]);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${t("history.arcade.tech.shareText", { n: hud.points, k: hud.punishes })}\nhttps://smashy.gg/arcade/tech-chase`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };
  // Tapping the picture runs you to the nearest spot (round 985). Grabbing and hitting are the two big buttons
  // under it since round 1018: tapping the opponent to grab and double-tapping for the hit misfired on Android (a
  // friend's test, Matthew: "try hard to make the buttons user friendly").
  const tapScreen = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = game.current;
    if (g.phase !== "round") return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const x = narrow ? px / NARROW.k + NARROW.x : px;
    act(x < (slotX(-1) + slotX(0)) / 2 ? "spotLeft" : x > (slotX(0) + slotX(1)) / 2 ? "spotRight" : "centre");
  };
  // A button reacts the moment a finger lands (not on lift), shows it was pressed, and buzzes once on Android.
  const pad = (what: Parameters<typeof act>[0], label: string, text: React.ReactNode, key: string, look: string) => (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        if (e.pointerType === "touch") navigator.vibrate?.(8);
        act(what);
      }}
      onClick={(e) => e.detail === 0 && act(what)} // a press from a screen reader or a switch
      onContextMenu={(e) => e.preventDefault()}
      className={`arcade-pad ${look}`}
    >
      {text}
      {key && <span className="keys-only arcade-pad-key">{key}</span>}
    </button>
  );
  // A reaction in real milliseconds: game frames are twice as long at half speed.
  // At the speed the game was played at (round 1349: it used the switch, which can be changed once a game is over).
  const reactMs = (frames: number) => Math.round((frames * 1000) / FPS / played);
  // A phase's name inside a result line ("frame 23 of tech in place").
  const noteText = (n: Note) => {
    if (!n.values || !("what" in n.values)) return t(n.key, n.values);
    const what = t(PHASE[n.values.what as PhaseName]);
    const face = n.values.face === "up" ? t("history.arcade.tech.faceUp") : n.values.face === "down" ? t("history.arcade.tech.faceDown") : "";
    return t(n.key, { ...n.values, what: face && n.values.what !== "bounce" && n.values.what !== "lying" ? `${what} (${face})` : what });
  };

  // Round 972: the opponent and the speed are picked above the screen (locked while playing); over the screen only
  // the Play button, or the score; the instructions are folded under "How to play".
  const playing = hud.phase === "round";
  return (
    <div className="flex flex-col gap-3" style={{ "--tile": GAME_LOOK.tech.color } as React.CSSProperties}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Picker label={t("history.arcade.tech.player")} options={CHASERS.map((v) => ({ key: v, label: characterName("melee", v) ?? v, icon: stockIconUrl({ game: "melee", character: v }), tile: cssTile(v) }))} value={player} onPick={setPlayer} locked={playing} token="P1" />
        <Picker label={t("history.arcade.tech.victim")} options={TECH_VICTIMS.map((v) => ({ key: v, label: characterName("melee", v) ?? v, icon: stockIconUrl({ game: "melee", character: v }), tile: cssTile(v) }))} value={victim} onPick={setVictim} locked={playing} token="CPU" />
      </div>
      {/* Practice (round 1031): one situation at a time, and the colour hints on or off. On a phone they fold behind
          Options (round 1534). */}
      <GameOptions>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="arcade-toggle" aria-pressed={half} disabled={playing} onClick={() => setHalf(half ? "" : "1")} title={t("history.arcade.tech.half")}>
          <span aria-hidden="true" className="arcade-toggle-dot" />
          {t("history.arcade.tech.halfShort")}
        </button>
        <div className="arcade-seg arcade-seg-4" role="group" aria-label={t("history.arcade.tech.drill")}>
          {DRILLS.map((d) => (
            <button key={d} type="button" disabled={playing} onClick={() => setDrill(d)} aria-pressed={drill === d}>
              {t(DRILL_LABEL[d])}
            </button>
          ))}
        </div>
        <button type="button" className="arcade-toggle" aria-pressed={hints} disabled={playing} onClick={() => setHints(hints ? "0" : "1")} title={t("history.arcade.tech.hintsHow")}>
          <span aria-hidden="true" className="arcade-toggle-dot" />
          {t("history.arcade.tech.hints")}
        </button>
        <DetailSwitch />
      </div>
      {(drill !== "all" || !hints) && <p className="-mt-1 text-meta text-muted">{[drill !== "all" && t("history.arcade.tech.drillNote"), !hints && t("history.arcade.tech.hintsHow")].filter(Boolean).join(" ")}</p>}
      </GameOptions>
      <GameStage ratio={W / H} playing={playing} pads bar={
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
          <span>{t("history.arcade.tech.points", { n: hud.points })}</span>
          <Stocks icon={stockIconUrl({ game: "melee", character: player })} left={hud.lives} total={START_LIVES} label={t("history.arcade.tech.lives", { n: hud.lives })} />
          <span className="tabular-nums">{t("history.arcade.tech.percent", { n: hud.percent })}</span>
          <span className="text-muted">{t("history.arcade.hl.best", { n: best })}</span>
        </div>
      }>
      <div ref={playArea} className="arcade-play-area flex flex-col gap-3" data-no-swipe>
      <p className="touch-only text-meta text-muted">{t("history.arcade.tech.touch", { move: hitName })}</p>
      <div className="arcade-stage-screen card relative overflow-hidden">
        <canvas ref={canvas} width={W} height={H} onPointerDown={tapScreen} className="block h-auto w-full touch-none select-none" />
        <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-col items-center px-3" role="status">
          {hud.phase === "round" && hud.note && (
            <p key={`${hud.note.key}-${hud.points}-${hud.lives}`} className={`arcade-pop badge border bg-overlay px-3 py-1 text-center text-sm ${hud.note.good ? "border-success text-success" : "border-danger"}`}>{noteText(hud.note)}</p>
          )}
          {hud.phase === "round" && hud.reaction !== null && <p className="arcade-pop badge mt-1 border border-line bg-overlay px-3 py-1 text-meta">{t("history.arcade.tech.react", { f: hud.reaction, ms: reactMs(hud.reaction) })}</p>}
        </div>
        {hud.phase !== "round" && (
          <div className="arcade-screen-over absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center">
            {hud.phase === "over" && hud.newBest && <Confetti />}
            {hud.phase === "over" && (
              <>
                <p id="arcade-said" className="arcade-pop text-3xl font-black italic tabular-nums">{t("history.arcade.tech.points", { n: hud.points })}</p>
                <p className="text-sm">{t("history.arcade.tech.punishes", { n: hud.punishes })}</p>
                {hud.average !== null && <p className="text-sm">{t("history.arcade.tech.reactAvg", { f: hud.average, ms: reactMs(hud.average) })}</p>}
                {hud.newBest && <p className="arcade-pop badge border border-success text-success">{t("history.arcade.hl.newBest")}</p>}
              </>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button type="button" onClick={() => act("grab")} autoFocus={hud.phase === "over"} aria-describedby={hud.phase === "over" ? "arcade-said" : undefined} className="arcade-promo-btn arcade-start-play">{t(hud.phase === "over" ? "history.arcade.hl.again" : "history.arcade.fq.play")} <Icon name="arrowRight" /></button>
              {hud.phase === "over" && hud.points > 0 && <button type="button" onClick={share} className="btn btn-md btn-outline">{t("history.arcade.share")}</button>}
            </div>
            {hud.phase !== "over" && half && <p className="text-meta">{t("history.arcade.tech.half")}</p>}
          </div>
        )}
      </div>
      {hud.phase === "over" && SITUATIONS.some((k) => hud.tally[k]) && (
        <div className="card arcade-pop p-3 text-sm">
          <p className="font-bold">{t("history.arcade.tech.s.by")}</p>
          <ul className="mt-1 grid grid-cols-1 gap-x-6 gap-y-0.5 sm:grid-cols-2">
            {SITUATIONS.filter((k) => hud.tally[k]).map((k) => {
              const [hit, seen] = hud.tally[k]!;
              return (
                <li key={k} className="flex justify-between gap-3">
                  <span>{t(`history.arcade.tech.s.${k}`)}</span>
                  <span className={`tabular-nums font-semibold ${hit === seen ? "text-success" : hit === 0 ? "text-danger" : ""}`}>{hit}/{seen}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {/* The controls, laid out like a controller (round 1018): moving under the left thumb, the two moves big under
          the right, Grab the biggest. */}
      <div className="arcade-pads" data-no-swipe>
        <div className="arcade-pads-move">
          {pad("left", t("history.arcade.tech.left"), <Icon name="triangleLeft" />, "A", "arcade-pad-dir")}
          {/* Crouch (round 1023): held, like holding down on the stick. */}
          <button
            type="button"
            aria-label={t("history.arcade.tech.crouch")}
            aria-pressed={crouching}
            onPointerDown={(e) => {
              e.preventDefault();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // not every pointer can be captured; the press still counts
              }
              if (e.pointerType === "touch") navigator.vibrate?.(8);
              crouch(true);
            }}
            onPointerUp={() => crouch(false)}
            onPointerCancel={() => crouch(false)}
            onLostPointerCapture={() => crouch(false)}
            onContextMenu={(e) => e.preventDefault()}
            className="arcade-pad arcade-pad-dir arcade-pad-crouch"
          >
            <Icon name="triangleDown" />
            <span className="keys-only arcade-pad-key">S</span>
          </button>
          {pad("right", t("history.arcade.tech.right"), <Icon name="triangleRight" />, "D", "arcade-pad-dir")}
        </div>
        <div className="arcade-pads-act">
          {pad("tilt", hitName, hitName, "W", "arcade-pad-hit")}
          {pad("grab", t("history.arcade.tech.grabBtn"), t("history.arcade.tech.grabBtn"), "Space", "arcade-pad-grab")}
        </div>
      </div>
      </div>
      </GameStage>
      <p className="keys-only text-meta text-muted">{t("history.arcade.tech.keys", { move: hitName })}</p>
      {padOn && <p className="text-meta text-muted">{t("history.arcade.pad.tech")} {t("history.arcade.pad.start")}</p>}
      <details className="arcade-start-how">
        <summary>{t("history.arcade.fq.howTo")}</summary>
        <ul className="mt-2 flex flex-col gap-1.5 text-sm">
          <li>{t("history.arcade.tech.how")}</li>
          <li className="font-semibold">{t("history.arcade.tech.shapes")}</li>
          <li>{t("history.arcade.tech.colours")}</li>
          <li>{t("history.arcade.tech.cc", { max: ccMaxPercent(victim, player) })}</li>
          <li className="text-meta text-muted">{t("history.arcade.tech.frames")}</li>
          <li className="text-meta text-muted">
            {t("history.arcade.tech.yours", { who: characterName("melee", player) ?? player, g1: mine.grab.active[0], g2: mine.grab.active[1], gt: mine.grab.total, move: hitName, h1: mine.tilt.active[0], h2: mine.tilt.active[1], free: mine.tilt.total + 1 })}
            {mine.move === "shine" && ` ${t("history.arcade.tech.shineJc")}`}
          </li>
          <li className="text-meta text-muted">{t("history.arcade.tech.outlines")}</li>
          <li className="text-meta text-muted">{t("history.arcade.tech.note")}</li>
        </ul>
      </details>
    </div>
  );
}
