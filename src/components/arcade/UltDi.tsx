"use client";
// DI survival for Ultimate (round 1394, Matthew's goal: "accurate visuals for ultimate di survival"). The Melee game's
// rules and controls (DiSurvival.tsx): a hit at a percent where it kills with no DI but the right DI lives; hold a
// direction while the hit freezes, read as the freeze ends. Flown with Ultimate's maths (lib/ultDi.ts on
// lib/ultimateKill.ts) on Final Destination's blast lines. What's drawn is the game's: both fighters painted from
// Ultimate's own files (Plain: their outlines), the attacker doing the real smash attack frame by frame and standing so
// its kill hit lands on you (where the hitbox is on that frame, ultDi.data.ts), you in the game's launch pose while you
// fly. The stage is Final Destination's floor and blast lines as plain lines (its model isn't read).
import Icon from "@/components/ui/Icon";
import GameStage, { GameOptions } from "@/components/arcade/GameStage";
import { useCallback, useEffect, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { Confetti, FighterSelect, Stocks } from "@/components/arcade/ArcadeBits";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { stageDetail } from "@/lib/stageDraw";
import { drawUltStage, ultStage } from "@/lib/ultStage";
import { usePad } from "@/components/arcade/usePad";
import { characterName, ULTIMATE_SELECT_ORDER } from "@/lib/characters";
import { padEdges } from "@/lib/gamepad";
import { watchShown } from "@/lib/frameLoop";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";
import { stockIconUrl } from "@/lib/mainBadge";
import { figuresReady, loadOutlines, loopFrame, paintFigure, type Outlines, type Tint } from "@/lib/outlines";
import { ultScale } from "@/lib/ultScale.data";
import type { Stick } from "@/lib/diSurvival";
import { FPS, framesAt } from "@/lib/techChase";
import { ULT_DI_CAST, type UltDiWho } from "@/lib/ultDi.data";
import { drawFx, drawMoveFx, loadFx, loadMoveFx, type Fx, type MoveFx } from "@/lib/ultEffects";
import { partsAt, type UltPart } from "@/lib/ultIntangible";
import { dealUltHit, resolveUltHit, ultDiQueuedFits, ultFlyPose, ultHeard, ULT_DI_STAGE, ULT_DI_WHO, type UltDiHit, type UltDiSolved } from "@/lib/ultDi";
import { showToast } from "@/components/ui/Toaster";
import { useLinkPick } from "@/lib/useLinkPick";
import { useStoredState } from "@/lib/useStoredState";
import { sharpen } from "@/lib/sharpCanvas";

const W = 640;
const H = 440;
const LEAD_FRAMES = 30; // the attacker stands in view this long before the move starts
const FREEZE_FRAMES = 60; // time to read the hit and choose (Smashy's own, not the move's hitlag)
const ZOOM_FRAMES = 24; // the camera pulling back as the flight starts
const RESULT_MS = 5000;
const SKIP_AFTER_MS = 700;
const LIVES = 3;
const GAP = 7; // the least distance between the two fighters' feet (an up smash's hit is above its user)
const ST = ULT_DI_STAGE;
const ARROWS: Record<string, string> = { "0,0": "·", "1,0": "→︎", "-1,0": "←︎", "0,1": "↑︎", "0,-1": "↓︎", "1,1": "↗︎", "-1,1": "↖︎", "1,-1": "↘︎", "-1,-1": "↙︎" };
const arrow = (s: Stick) => {
  if (!s.x && !s.y) return ARROWS["0,0"];
  const a = (Math.round(Math.atan2(s.y, s.x) / (Math.PI / 4)) * Math.PI) / 4;
  return ARROWS[`${Math.round(Math.cos(a)) || 0},${Math.round(Math.sin(a)) || 0}`];
};
const ZONE: Record<"top" | "side" | "bottom", MessageKey> = { top: "history.arcade.di.zone.top", side: "history.arcade.di.zone.side", bottom: "history.arcade.di.zone.bottom" };
const PART: Record<UltPart, MessageKey> = { arms: "history.arcade.dU.part.arms", head: "history.arcade.dU.part.head", legs: "history.arcade.dU.part.legs" };
const MOVE_NAME: Record<string, MessageKey> = { fsmash: "history.arcade.mv.fsmash", usmash: "history.arcade.mv.usmash", dsmash: "history.arcade.mv.dsmash",
  // round 1521: Steve's forward smash with each craft sword
  fsmashWood: "history.arcade.mv.fsmashWood", fsmashStone: "history.arcade.mv.fsmashStone", fsmashIron: "history.arcade.mv.fsmashIron",
  fsmashGold: "history.arcade.mv.fsmashGold", fsmashDiamond: "history.arcade.mv.fsmashDiamond" };

type Phase = "idle" | "loading" | "windup" | "freeze" | "flight" | "result" | "over";
// A lost stock goes straight to the next hit (round 1537, Matthew: "After losing a stock in di survival the segment
// between gameplay is unnecessary"). Before, rounds 1405-1514 showed the game's respawn: gone for 60 frames, down on
// its respawn plate for 60, then standing invincible for 120, about four seconds between hits; the stocks over the
// picture already show the loss.
/** The stage's outline (game units), from the game's own floor: Battlefield's main floor in
 *  stage/common/shared/param/battle_common.lvd (COL_00_Ring01), the curve Final Destination's floor also names (round 1511).
 *  Its edges at ±79.99 are Final Destination's ledges (ST.edge 80). */
const FLOOR_SHAPE: readonly (readonly [number, number])[] = [[-79.99, 0], [79.99, 0], [79.99, -8.32], [64.39, -25.1], [41.42, -40.12], [-41.4, -40.1], [-64.39, -25.11], [-79.99, -8.32]];
type Game = { phase: Phase; hit: UltDiHit | null; at: number; loadedAt: number; solved: UltDiSolved | null; stick: Stick; analog: boolean; used: Stick; lives: number; survived: number; victim: UltDiWho };
type Note = { key: MessageKey; values: Record<string, string | number>; good: boolean };
type Hud = { phase: Phase; lives: number; survived: number; hit: UltDiHit | null; note: Note | null; newBest: boolean; deaths: { hit: UltDiHit; note: Note }[] };

const files: Record<string, Outlines | null | undefined> = {};
const need = (who: string) => {
  if (who in files) return;
  files[who] = undefined;
  loadOutlines(who, "ultimate/di").then((o) => (files[who] = o));
};
const loaded = (who: string) => files[who] !== undefined;
// Round 1430: the game's own effects, as in the parry trainer: each smash's charge spark and ground dust (round 1428),
// and the hit burst where the kill hit lands. Missing pictures (the public copy) just draw nothing.
const moveFx: Record<string, MoveFx | null> = {};
let hitFx: Fx | null = null;
// Round 1508: the game's KO blast (the shared effect file's sys_dead, effect set P_CmnDead: the long streak of colored
// light and confetti), drawn by tools/ultimate-files/movefx.py common.
let deadFx: MoveFx | null = null;
let deadAsked = false;
const needFx = (who: string, move: string) => {
  if (!hitFx) loadFx("hit").then((f) => (hitFx = f));
  if (!deadAsked) {
    deadAsked = true;
    loadMoveFx("common", "dead").then((f) => (deadFx = f));
  }
  const name = `${who}.${move}`;
  if (!(name in moveFx)) {
    moveFx[name] = null;
    loadMoveFx(who, move).then((f) => (moveFx[name] = f));
  }
};

/** Where the attacker stands (you are at 0) and which way they face: so the move's kill hit lands on you. */
// Round 1510: where the kill hit is, from the attacker's bones on its hitting frame, at the game's size for the attacker
// (fighter_param.prc scale, lib/ultScale.data.ts; the bones were read at the model's own size).
const hitAt = (hit: UltDiHit) => ({ x: hit.at.x * ultScale(hit.attacker), y: hit.at.y * ultScale(hit.attacker) });
const placeOf = (hit: UltDiHit) => ({ x: -Math.max(GAP, Math.abs(hitAt(hit).x)), dir: (hit.at.x >= 0 ? 1 : -1) as 1 | -1 });

type Cam = { cx: number; cy: number; s: number };
const CLOSE = (ax: number): Cam => ({ cx: ax / 2, cy: 11, s: 9 });
const WIDE: Cam = { cx: (ST.left + ST.right) / 2, cy: (ST.top + ST.bottom) / 2, s: Math.min((W - 40) / (ST.right - ST.left), (H - 40) / (ST.top - ST.bottom)) };
const mix = (a: Cam, b: Cam, t: number): Cam => {
  const e = t * t * (3 - 2 * t);
  return { cx: a.cx + (b.cx - a.cx) * e, cy: a.cy + (b.cy - a.cy) * e, s: a.s * Math.pow(b.s / a.s, e) };
};

function figure(ctx: CanvasRenderingContext2D, cam: Cam, who: string, state: string, frame: number, x: number, y: number, dir: 1 | -1, color: string, tint: Tint | null = null) {
  const o = files[who];
  ctx.save();
  ctx.translate(W / 2 + (x - cam.cx) * cam.s, H / 2 - (y - cam.cy) * cam.s);
  ctx.scale(dir, 1);
  // Round 1510: each fighter at the game's own size for it (fighter_param.prc scale).
  const drawn = o ? paintFigure(ctx, o, `ult-di:${who}`, state, Math.max(1, frame), (cam.s * ultScale(who)) / (o.unit ?? 4), color, color, tint) : false;
  if (!drawn) {
    // No pictures (the public copy): a plain dot where the fighter is.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -6 * cam.s, 5 * cam.s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function draw(ctx: CanvasRenderingContext2D, g: Game, now: number) {
  const hit = g.hit;
  const f = framesAt(now - g.at);
  const place = hit ? placeOf(hit) : { x: -18, dir: 1 as const };
  const flying = g.phase === "flight" || g.phase === "result";
  const cam = flying ? mix(CLOSE(place.x), WIDE, Math.min(1, (g.phase === "result" ? 1e9 : f) / ZOOM_FRAMES)) : CLOSE(place.x);
  const X = (x: number) => W / 2 + (x - cam.cx) * cam.s;
  const Y = (y: number) => H / 2 - (y - cam.cy) * cam.s;
  sharpen(ctx, W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1b1650");
  bg.addColorStop(1, "#0b0a24");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Final Destination: its floor, the stage under it, and the blast lines (red dashes); the one you crossed lights up.
  // Round 1513: the stage's outline is the game's own floor shape (FLOOR_SHAPE), not a made-up slab. Round 1540: with
  // Graphics on Detailed, the stage as the game draws it (lib/ultStage.ts), painted from its own model.
  const pic = stageDetail() ? ultStage("end") : null;
  if (pic) drawUltStage(ctx, pic, X(0), Y(0), cam.s);
  else {
    ctx.fillStyle = "rgba(120,110,200,0.35)";
    ctx.beginPath();
    FLOOR_SHAPE.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(x), Y(y)));
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(200,205,255,0.8)";
    ctx.fillRect(X(-ST.edge), Y(0) - 1, (2 * ST.edge) * cam.s, 3);
  }
  const ko = g.phase === "result" ? g.solved?.mine.ko : null;
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  const line = (zone: "top" | "side" | "bottom", x1: number, y1: number, x2: number, y2: number) => {
    ctx.strokeStyle = ko === zone ? "rgba(255,90,80,1)" : "rgba(255,107,94,0.55)";
    ctx.beginPath();
    ctx.moveTo(X(x1), Y(y1));
    ctx.lineTo(X(x2), Y(y2));
    ctx.stroke();
  };
  line("top", ST.left, ST.top, ST.right, ST.top);
  line("bottom", ST.left, ST.bottom, ST.right, ST.bottom);
  line("side", ST.left, ST.bottom, ST.left, ST.top);
  line("side", ST.right, ST.bottom, ST.right, ST.top);
  ctx.setLineDash([]);
  if (!hit) {
    figure(ctx, cam, g.victim, "Wait", loopFrame(files[g.victim] ?? null, "Wait"), 0, 0, -1, "#e8ecff");
    return;
  }
  const a = ULT_DI_CAST[hit.attacker];
  const moveLen = a.frames[hit.at.state];
  // The attacker: standing, then the move up to its hitting frame, held through the freeze, then the rest of it.
  let aState = "Wait";
  let aFrame = loopFrame(files[hit.attacker] ?? null, "Wait");
  if (g.phase === "windup" && f >= LEAD_FRAMES) [aState, aFrame] = [hit.at.state, f - LEAD_FRAMES + 1];
  else if (g.phase === "freeze") [aState, aFrame] = [hit.at.state, hit.at.hit];
  else if (flying && hit.at.hit + f <= moveLen && g.phase === "flight") [aState, aFrame] = [hit.at.state, hit.at.hit + f];
  figure(ctx, cam, hit.attacker, aState, aFrame, place.x, 0, place.dir, "#e8ecff");
  // Not during Smashy's reading pause (60 frames, longer than the game's hitlag), where a held spark would hide the hit.
  if (aState === hit.at.state && g.phase !== "freeze") {
    ctx.save();
    ctx.translate(X(place.x), Y(0));
    ctx.scale(place.dir, 1);
    drawMoveFx(ctx, moveFx[`${hit.attacker}.${hit.key}`] ?? null, aFrame, 0, 0, cam.s * ultScale(hit.attacker));
    ctx.restore();
  }
  // You: standing, then shaking in the launch pose through the freeze, then flying along your launch.
  const pose = ultFlyPose(hit, g.victim);
  const v = ULT_DI_CAST[g.victim];
  if (g.phase === "freeze") {
    const shake = (f % 4 < 2 ? 1 : -1) * 0.5;
    figure(ctx, cam, g.victim, pose, 1, shake, 0, -1, "#ffd447");
    // The hit burst plays through the freeze, centered where the move's hitbox is on its hitting frame.
    drawFx(ctx, hitFx, f, X(place.x + place.dir * hitAt(hit).x), Y(hitAt(hit).y), cam.s);
  } else if (flying && g.solved) {
    const s = g.solved;
    const n = g.phase === "result" ? s.mine.points.length : Math.min(s.mine.points.length, f + 1);
    // The same hit with no DI (dashed), and yours (yellow); after it, the best DI (green dashes).
    const path = (pts: [number, number][], upTo: number, color: string, dash: number[]) => {
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      pts.slice(0, upTo).forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      ctx.stroke();
      ctx.setLineDash([]);
    };
    path(s.none.points, s.none.points.length, "rgba(255,255,255,0.45)", [5, 5]);
    if (g.phase === "result") path(s.best.flight.points, s.best.flight.points.length, "rgba(110,231,160,0.8)", [3, 5]);
    path(s.mine.points, n, "#ffd447", []);
    const [x, y] = s.mine.points[n - 1];
    if (g.phase === "result" && s.mine.ko) {
      // Lost: you're gone in the KO blast where you crossed the line. Which way it points is Smashy's choice, back
      // toward the stage's middle as it looks in the game (the code that turns it wasn't read); the picture's streak
      // points up, so it's turned from up to that way.
      const turn = Math.atan2(WIDE.cx - x, WIDE.cy - y);
      ctx.save();
      ctx.translate(X(x), Y(y));
      ctx.rotate(turn);
      drawMoveFx(ctx, deadFx, f + 1, 0, 0, cam.s);
      ctx.restore();
    } else figure(ctx, cam, g.victim, pose, Math.min(v.frames[pose], n), x, y, -1, "#ffd447");
  } else {
    figure(ctx, cam, g.victim, "Wait", loopFrame(files[g.victim] ?? null, "Wait"), 0, 0, -1, "#e8ecff");
  }
}

/** The fighters in the order of the game's own select screen (the roster in lib/characters.ts), Pyra before Mythra. */
const rosterSpot = (v: string) => {
  const at = ULTIMATE_SELECT_ORDER.indexOf(v === "pyra" || v === "mythra" ? "pyra-and-mythra" : v);
  return (at < 0 ? 999 : at) + (v === "mythra" ? 0.5 : 0);
};
const PICK_ORDER = [...ULT_DI_WHO].sort((a, b) => rosterSpot(a) - rosterSpot(b));

/** After the last life, how long before a key or a controller button starts again. */
const OVER_WAIT_MS = 700;

export default function UltDi() {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  // Round 1625: remembered in this browser, as the tech chase remembers who you play.
  const [victimStored, setVictim] = useStoredState("arcade.di.ult.victim", "fox");
  const victim: UltDiWho = (ULT_DI_WHO as readonly string[]).includes(victimStored) ? (victimStored as UltDiWho) : "fox";
  useLinkPick(ULT_DI_WHO, setVictim); // ?as=fox (round 1696)
  const game = useRef<Game>({ phase: "idle", hit: null, at: 0, loadedAt: 0, solved: null, stick: { x: 0, y: 0 }, analog: false, used: { x: 0, y: 0 }, lives: LIVES, survived: 0, victim: "fox" });
  const held = useRef(new Set<string>());
  const skip = useRef(false);
  // When the last score appeared (round 1625): a press meant for the game a moment before mustn't start a new one.
  const overAt = useRef(0);
  const canStart = () => game.current.phase === "idle" || (game.current.phase === "over" && performance.now() - overAt.current > OVER_WAIT_MS);
  const [bestStored, setBest] = useStoredState(`arcade.di.ult.best.${victim}`, "0");
  const best = Number(bestStored) || 0;
  const bestRef = useRef(best);
  useEffect(() => {
    bestRef.current = best;
  }, [best]);
  const [hud, setHud] = useState<Hud>({ phase: "idle", lives: LIVES, survived: 0, hit: null, note: null, newBest: false, deaths: [] });
  const [holding, setHolding] = useState("·");
  useEffect(() => {
    need(victim);
    if (game.current.phase === "idle" || game.current.phase === "over") game.current.victim = victim;
  }, [victim]);

  // The next hit is dealt ahead, so its pictures load while the last result is read; kept with the run it was dealt for.
  const queued = useRef<{ victim: UltDiWho; survived: number; hit: UltDiHit } | null>(null);
  const deal = useCallback((who: UltDiWho, survived: number) => {
    const hit = dealUltHit(Math.random, who, survived);
    need(hit.attacker);
    needFx(hit.attacker, hit.key);
    queued.current = { victim: who, survived, hit };
  }, []);
  useEffect(() => deal(victim, 0), [deal, victim]);

  const nextHit = useCallback((now: number) => {
    const g = game.current;
    // Round 1659: only a hit dealt for this run, this far in. Coming back to the page mid-game runs the effect above again,
    // and its first hit of a new run (the easiest) used to be played as the next one. The Melee game checks the same.
    const q = queued.current;
    if (!ultDiQueuedFits(q, g.victim, g.survived)) deal(g.victim, g.survived);
    const { hit } = queued.current!;
    queued.current = null;
    Object.assign(g, { hit, at: now, loadedAt: now, solved: null, phase: "loading" });
    setHud((h) => ({ ...h, phase: "loading", hit, note: null }));
  }, [deal]);

  const goOn = () => {
    const g = game.current;
    if (g.phase === "result" && performance.now() - g.at > SKIP_AFTER_MS) skip.current = true;
  };
  const playArea = useRef<HTMLDivElement>(null);
  const start = useCallback(() => {
    playArea.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const g = game.current;
    Object.assign(g, { phase: "idle", hit: null, solved: null, used: { x: 0, y: 0 }, lives: LIVES, survived: 0, victim });
    setHud({ phase: "loading", lives: LIVES, survived: 0, hit: null, note: null, newBest: false, deaths: [] });
    nextHit(performance.now());
  }, [nextHit, victim]);

  // When the page was left by a link: Next keeps it and starts the frame loop again when you come back, so the game waits,
  // as it does for a hidden tab. All the time away used to be judged at once, and a life was gone.
  const leftAt = useRef<number | null>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    if (leftAt.current !== null && game.current.phase !== "idle") game.current.at += performance.now() - leftAt.current;
    const view = watchShown(ctx.canvas);
    let id = requestAnimationFrame(function frame(now) {
      const g = game.current;
      const f = framesAt(now - g.at);
      const hit = g.hit;
      if (g.phase === "loading" && hit && loaded(hit.attacker) && loaded(g.victim)) {
        const list = [files[hit.attacker], files[g.victim]].filter((o): o is Outlines => !!o);
        if (figuresReady(list, now - g.loadedAt)) {
          Object.assign(g, { phase: "windup", at: now });
          setHud((h) => ({ ...h, phase: "windup" }));
        }
      } else if (g.phase === "windup" && hit && f >= LEAD_FRAMES + hit.at.hit - 1) {
        Object.assign(g, { phase: "freeze", at: now });
        setHud((h) => ({ ...h, phase: "freeze" }));
      } else if (g.phase === "freeze" && hit && f >= FREEZE_FRAMES) {
        // The stick is read as the freeze ends, as the game reads it on the last frame of hitlag.
        g.used = ultHeard(g.stick, g.analog);
        g.solved = resolveUltHit(hit, g.victim, g.used);
        Object.assign(g, { phase: "flight", at: now });
        setHud((h) => ({ ...h, phase: "flight" }));
      } else if (g.phase === "flight" && g.solved && hit && f >= Math.min(g.solved.mine.points.length, FPS * 3)) {
        const s = g.solved;
        Object.assign(g, { phase: "result", at: now });
        if (s.mine.ko) g.lives--;
        else g.survived++;
        if (g.lives > 0) deal(g.victim, g.survived);
        const note: Note = s.mine.ko
          ? { key: "history.arcade.di.r.died", values: { zone: s.mine.ko, arrow: arrow(s.best.stick), you: arrow(g.used) }, good: false }
          : { key: "history.arcade.di.r.lived", values: { deg: Math.abs(Math.round(s.turned)), you: arrow(g.used) }, good: true };
        setHud((h) => ({ ...h, phase: "result", lives: g.lives, survived: g.survived, note, deaths: s.mine.ko ? [...h.deaths, { hit, note }] : h.deaths }));
      } else if (g.phase === "result" && (now - g.at > RESULT_MS || skip.current)) {
        skip.current = false;
        if (g.lives > 0) nextHit(now);
        else {
          g.phase = "over";
          overAt.current = now;
          const newBest = g.survived > bestRef.current;
          if (newBest) setBest(String(g.survived));
          setHud((h) => ({ ...h, phase: "over", newBest }));
        }
      }
      if (view.shown) draw(ctx, g, now);
      id = requestAnimationFrame(frame);
    });
    return () => {
      leftAt.current = performance.now();
      cancelAnimationFrame(id);
      view.stop();
    };
  }, [deal, nextHit, setBest]);

  const readStick = useCallback(() => {
    const k = held.current;
    const stick = { x: (k.has("right") ? 1 : 0) - (k.has("left") ? 1 : 0), y: (k.has("up") ? 1 : 0) - (k.has("down") ? 1 : 0) };
    game.current.stick = stick;
    game.current.analog = false;
    setHolding(arrow(stick));
  }, []);
  useEffect(() => {
    const dir = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      return k === "a" || k === "arrowleft" ? "left" : k === "d" || k === "arrowright" ? "right" : k === "w" || k === "arrowup" ? "up" : k === "s" || k === "arrowdown" ? "down" : null;
    };
    const typing = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const d = dir(e);
      if (d) {
        e.preventDefault();
        held.current.add(d);
        readStick();
      } else if ((e.key === " " || e.key === "Enter") && !e.repeat) {
        const p = game.current.phase;
        if (p === "result") {
          e.preventDefault();
          goOn();
        } else if (e.key === " ") {
          e.preventDefault();
          if (canStart()) start();
        }
      }
    };
    const up = (e: KeyboardEvent) => {
      const d = dir(e);
      if (!d) return;
      held.current.delete(d);
      readStick();
    };
    const away = () => {
      held.current.clear();
      readStick();
    };
    let hiddenAt = 0;
    const onHide = () => {
      if (document.hidden) hiddenAt = performance.now();
      else if (hiddenAt) {
        if (game.current.phase !== "idle") game.current.at += performance.now() - hiddenAt;
        hiddenAt = 0;
      }
    };
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [readStick, start]);

  const padOn = usePad((now, was) => {
    if (now.x !== was.x || now.y !== was.y) {
      game.current.stick = { x: now.x, y: now.y };
      game.current.analog = true;
      setHolding(arrow(ultHeard(game.current.stick, true)));
    }
    if (padEdges(now, was).any) {
      const p = game.current.phase;
      if (p === "result") goOn();
      else if (canStart()) start();
    }
  });

  // The touch stick, as in the Melee game: it appears where the thumb lands and follows it.
  const knob = useRef<HTMLSpanElement>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const [stickAt, setStickAt] = useState<{ x: number; y: number } | null>(null);
  const REACH = 48;
  const BASE = 72;
  const setStick = (stick: Stick, kx: number, ky: number) => {
    game.current.stick = stick;
    game.current.analog = true;
    setHolding(arrow(ultHeard(stick, true)));
    if (knob.current) knob.current.style.transform = `translate(${kx}px, ${ky}px)`;
  };
  const touchMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const o = origin.current;
    if (!o) return;
    let dx = e.clientX - o.x;
    let dy = e.clientY - o.y;
    const d = Math.hypot(dx, dy);
    if (d > REACH) {
      dx = (dx / d) * REACH;
      dy = (dy / d) * REACH;
    }
    setStick({ x: dx / REACH, y: -dy / REACH }, dx, dy);
  };
  const touchDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = game.current.phase;
    if (p === "idle" || p === "over" || (e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    goOn();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // not every pointer can be captured; the press still counts
    }
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(BASE, Math.min(r.width - BASE, e.clientX - r.left));
    const y = Math.max(BASE, Math.min(r.height - BASE, e.clientY - r.top));
    origin.current = { x: r.left + x, y: r.top + y };
    setStickAt({ x, y });
    touchMove(e);
  };
  const letGo = () => {
    origin.current = null;
    setStickAt(null);
    setStick({ x: 0, y: 0 }, 0, 0);
  };

  const noteText = (n: Note) => t(n.key, "zone" in n.values ? { ...n.values, zone: t(ZONE[n.values.zone as "top" | "side" | "bottom"]) } : n.values);
  const hitText = (h: UltDiHit) => `${characterName("ultimate", h.attacker) ?? h.attacker}: ${t(MOVE_NAME[h.key])}`;
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${t("history.arcade.di.shareText", { n: hud.survived })}\nhttps://smashy.gg/arcade/di?game=ultimate`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };
  const idle = hud.phase === "idle" || hud.phase === "over";
  return (
    <div className="flex flex-col gap-3" style={{ "--tile": GAME_LOOK.di.color } as React.CSSProperties}>
      <div className="flex flex-col gap-3">
        <FighterSelect label={t("history.arcade.di.victim")} options={PICK_ORDER.map((v) => ({ key: v, label: characterName("ultimate", v) ?? v, icon: stockIconUrl({ game: "ultimate", character: v }) }))} value={victim} onPick={setVictim} locked={!idle} />
        <GameOptions>
          <DetailSwitch />
        </GameOptions>
      </div>
      <GameStage ratio={W / H} playing={!idle} bar={
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
          <span>{t("history.arcade.di.survived", { n: hud.survived })}</span>
          <Stocks icon={stockIconUrl({ game: "ultimate", character: victim })} left={hud.lives} total={LIVES} label={t("history.arcade.tech.lives", { n: hud.lives })} />
          <span className="text-muted">{t("history.arcade.hl.best", { n: best })}</span>
        </div>
      }>
      <div ref={playArea} className="arcade-play-area flex flex-col gap-3">
        <p className="touch-only text-meta text-muted">{t("history.arcade.di.touch")}</p>
        <div data-phase={hud.phase} className={`arcade-stage-screen card relative select-none overflow-hidden ${idle ? "" : "touch-none"}`} onPointerDown={touchDown} onPointerMove={touchMove} onPointerUp={letGo} onPointerCancel={letGo}>
          <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />
          {stickAt && (
            <div aria-hidden="true" className={`arcade-stick ${holding !== "·" ? "arcade-stick-on" : ""}`} style={{ left: stickAt.x, top: stickAt.y }}>
              <span ref={knob} className="arcade-stick-knob">{holding !== "·" ? holding : ""}</span>
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-col items-center gap-2 px-3 text-center" role="status">
            {!idle && hud.hit && (
              <p className="badge border border-line bg-overlay px-3 py-1 text-sm">
                {hitText(hud.hit)} · {t("history.arcade.di.at", { n: hud.hit.percent })}
                {hud.phase === "freeze" && <span className="ml-2 font-bold text-brand">{t("history.arcade.di.hold")} {holding}</span>}
              </p>
            )}
            {hud.phase === "freeze" && hud.hit && (() => {
              // The attacker's body parts that can't be hit on this frame of the move (round 1399), from Ultimate Hitboxes.
              const p = partsAt(hud.hit.attacker, hud.hit.at.state, hud.hit.at.hit);
              return p.parts.length ? (
                <p className="badge border border-line bg-overlay px-3 py-1 text-meta">
                  {t("history.arcade.dU.parts", { who: characterName("ultimate", hud.hit.attacker) ?? hud.hit.attacker, parts: p.parts.map((x) => t(PART[x])).join(", "), from: p.from, to: p.to })}
                </p>
              ) : null;
            })()}
            {hud.phase === "result" && hud.note && (
              <div key={`${hud.survived}-${hud.lives}`} className="arcade-pop flex flex-col items-center gap-1">
                <p className={`badge border bg-overlay px-3 py-1 text-sm ${hud.note.good ? "border-success text-success" : "border-danger"}`}>{noteText(hud.note)}</p>
                <span className="arcade-result-timer" style={{ animationDuration: `${RESULT_MS}ms` }} />
                <span className="text-meta opacity-80">
                  <span className="touch-only">{t("history.arcade.di.goOnTap")}</span>
                  <span className="keys-only">{t("history.arcade.di.goOnKey")}</span>
                </span>
              </div>
            )}
          </div>
          {idle && (
            <div className="arcade-screen-over absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center">
              {hud.phase === "over" && hud.newBest && <Confetti />}
              {hud.phase === "over" && (
                <>
                  <p id="arcade-said" className="arcade-pop text-3xl font-black italic tabular-nums">{t("history.arcade.di.survived", { n: hud.survived })}</p>
                  {hud.newBest && <p className="arcade-pop badge border border-success text-success">{t("history.arcade.hl.newBest")}</p>}
                  <ul className="flex max-w-md flex-col gap-1 text-left text-meta">
                    {hud.deaths.map((d, i) => (
                      <li key={i}><span className="font-semibold">{hitText(d.hit)} · {d.hit.percent}%</span> <span className="text-white/75">{noteText(d.note)}</span></li>
                    ))}
                  </ul>
                </>
              )}
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button type="button" onClick={() => canStart() && start()} autoFocus={hud.phase === "over"} aria-describedby={hud.phase === "over" ? "arcade-said" : undefined} className="arcade-promo-btn arcade-start-play">{t(hud.phase === "over" ? "history.arcade.hl.again" : "history.arcade.fq.play")} <Icon name="arrowRight" /></button>
                {hud.phase === "over" && hud.survived > 0 && <button type="button" onClick={share} className="btn btn-md btn-outline">{t("history.arcade.share")}</button>}
              </div>
            </div>
          )}
        </div>
      </div>
      </GameStage>
      <p className="keys-only text-meta text-muted">{t("history.arcade.di.keys")}</p>
      {padOn && <p className="text-meta text-muted">{t("history.arcade.pad.di")} {t("history.arcade.pad.start")}</p>}
      <details className="arcade-start-how">
        <summary>{t("history.arcade.fq.howTo")}</summary>
        <ul className="mt-2 flex flex-col gap-1.5 text-sm">
          <li>{t("history.arcade.di.how")}</li>
          <li>{t("history.arcade.di.tip")} {t("history.arcade.dU.best")}</li>
          <li className="text-meta text-muted">{t("history.arcade.dU.maths")}</li>
          <li className="text-meta text-muted">{t("history.arcade.dU.looks")}</li>
          <li className="text-meta text-muted">{t("history.arcade.dU.states")}</li>
        </ul>
      </details>
    </div>
  );
}
