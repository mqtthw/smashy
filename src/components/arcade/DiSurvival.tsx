"use client";
// DI survival (round 950): you get hit, on Final Destination, by a move at a percent where it kills with no
// DI but can be survived. While the hit freezes, hold a direction (WASD); when the freeze ends that direction
// bends the launch by up to 18 degrees, and the launch is flown frame by frame with Melee's knockback maths
// (lib/diSurvival.ts, with its sources). The dashed line is where no DI would have sent you. Three stocks; the
// best run is kept in this browser. Plain shapes only until round 977 (Matthew: "we want accurate visuals for the
// DI survival game because the visual cues of seeing the move that you are DIing is essential"): now the attacker
// does the real move (their outline, frame by frame) up to the frame it hits, placed so its hitbox is on you; the
// freeze holds both there with you in the hit pose the game picks; then you tumble along the launch in that pose
// while the attacker finishes the move (lib/diVisuals.ts). The camera is close for the move and pulls back for the
// flight. Where the outlines aren't served (the public copy), the plain shapes are drawn instead.
import Icon from "@/components/ui/Icon";
import GameStage, { GameOptions } from "@/components/arcade/GameStage";
import { useCallback, useEffect, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { Confetti, Picker, Stocks } from "@/components/arcade/ArcadeBits";
import { showToast } from "@/components/ui/Toaster";
import { characterName } from "@/lib/characters";
import { stockIconUrl } from "@/lib/mainBadge";
import { cssTile } from "@/lib/cssTile";
import { drawStage, drawStageArt, movingPlatforms } from "@/lib/stageDraw";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { STAGE_SHAPES } from "@/lib/stageShapes.data";
import { DI_VICTIMS, STAGES, STAGE_KEYS, dealHit, launchAngle, passedTopAlive, resolveHit, touchStick, type DiHit, type Stage, type StageKey, type Stick, type Victim } from "@/lib/diSurvival";
import { hitScene, type HitScene } from "@/lib/diVisuals";
import { loadOutlines, paintFigure, picturesReady, type Outlines, lessMotion, loopFrame } from "@/lib/outlines";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";
import { FPS, framesAt } from "@/lib/techChase";
import { useLinkPick } from "@/lib/useLinkPick";
import { useStoredState } from "@/lib/useStoredState";
import { padEdges } from "@/lib/gamepad";
import { usePad } from "@/components/arcade/usePad";
import { watchShown } from "@/lib/frameLoop";
import { sharpen } from "@/lib/sharpCanvas";

const W = 640;
const H = 440;
// Pixels per game unit and where the ground is drawn: set for the stage being played, so the biggest (Dream
// Land) and the smallest (Yoshi's Story) both fill the picture.
let S = 1.2;
let GROUND_Y = 250;
const fit = (stage: Stage) => {
  S = Math.min((W - 40) / (stage.right - stage.left), (H - 44) / (stage.top - stage.bottom));
  GROUND_Y = 20 + stage.top * S;
};
const sx = (x: number) => W / 2 + x * S;
const sy = (y: number) => GROUND_Y - y * S;
/**
 * How long the attacker stands in view before their move starts (round 1137, Matthew: "the opponent character is
 * invisible ... until right before they attack"): they used to appear on the move's first frame, only a few frames
 * before a fast hit, and not at all while their pictures were still loading.
 */
const LEAD_FRAMES = 30;
const FREEZE_FRAMES = 60; // time to read the hit and choose (Smashy's own, not the move's hitlag)
// How long the result stays up (round 1019: 2.2 s was too short to read, from a tester via Matthew). A tap on the
// picture, Space or Enter goes on sooner, but not in the first SKIP_AFTER_MS, so a thumb still down can't skip it.
const RESULT_MS = 5000;
const SKIP_AFTER_MS = 700;
const LIVES = 3;
// Each arrow ends in U+FE0E so iPhones draw it as text, not as a blue emoji tile (round 984).
const ARROWS: Record<string, string> = { "0,0": "·", "1,0": "→︎", "-1,0": "←︎", "0,1": "↑︎", "0,-1": "↓︎", "1,1": "↗︎", "-1,1": "↖︎", "1,-1": "↘︎", "-1,-1": "↙︎" };
/** The arrow for a stick: a keyboard's own, or the nearest of the eight to a touch stick's angle (round 985). */
const arrow = (s: Stick) => {
  if (!s.x && !s.y) return ARROWS["0,0"];
  const a = (Math.round(Math.atan2(s.y, s.x) / (Math.PI / 4)) * Math.PI) / 4;
  return ARROWS[`${Math.round(Math.cos(a)) || 0},${Math.round(Math.sin(a)) || 0}`];
};
const ZONE: Record<"top" | "side" | "bottom", MessageKey> = { top: "history.arcade.di.zone.top", side: "history.arcade.di.zone.side", bottom: "history.arcade.di.zone.bottom" };

type Solved = ReturnType<typeof resolveHit>;
/** The stick as the game hears it: a touch stick inside the deadzone is no stick at all. */
const heard = (g: Pick<Game, "stick" | "analog">) => (g.analog ? touchStick(g.stick) : g.stick);
// "loading" (round 1106): the hit is chosen and waits for both fighters' pictures before its wind-up starts.
type Game = { phase: "idle" | "loading" | "windup" | "freeze" | "flight" | "result" | "over"; hit: DiHit | null; scene: HitScene | null; at: number; solved: Solved | null; stick: Stick; analog: boolean; used: Stick; lives: number; survived: number; victim: Victim; stage: Stage };
// The characters' outlines, by who (loaded as they're needed): the trainers' set, and Does it kill?'s for the moves
// added in round 1020 (every kill move of twelve characters), used when the first doesn't have the move.
const figs: Record<string, Outlines | null> = {};
const killFigs: Record<string, Outlines | null> = {};
/** Characters whose two files have both answered (there or not): nothing more of theirs is coming. */
const settled = new Set<string>();
const asked: Record<string, number> = {};
const need = (who: string) => {
  // Neither file came (round 1144: a download that failed on Matthew's phone left the attacker a red block until the
  // page was reloaded): asked for again, at most every 15 seconds. Files that aren't there aren't fetched twice.
  if (settled.has(who) && !figs[who] && !killFigs[who] && performance.now() - (asked[who] ?? 0) > 15_000) {
    settled.delete(who);
    delete figs[who];
    delete killFigs[who];
  }
  if (!(who in figs)) {
    asked[who] = performance.now();
    figs[who] = null;
    killFigs[who] = null;
    Promise.all([
      loadOutlines(who).then((o) => {
        figs[who] = o;
      }),
      loadOutlines(who, "kill").then((o) => {
        killFigs[who] = o;
      }),
    ]).then(() => settled.add(who));
  }
};
/** The first of a character's two files that has this move, once it's loaded. */
const setWith = (who: string, state: string) => [figs[who], killFigs[who]].find((o) => o?.states[state]?.length);
/**
 * Whether a move can be shown: its file is here and its pictures are unpacked (round 1106, Matthew's screenshot of a
 * red block where the attacker should be: the file only started downloading as the hit began, so the wind-up, the
 * cue this trainer teaches, was missed the first time each attacker came up).
 */
const ready = (who: string, state: string, mirrored: boolean) => {
  const o = setWith(who, state);
  // No file has the move: ready once both have answered (the open-source copy has no pictures at all).
  return o ? picturesReady(o, state, mirrored) : settled.has(who);
};
/** ...and everything a hit shows: the attacker facing its way, you facing them. */
const hitReady = (scene: { attacker: string; state: string; pose: string }, victim: string, facing: number) =>
  ready(scene.attacker, scene.state, facing < 0) && ready(scene.attacker, "Wait", facing < 0) && ready(victim, "Wait", facing > 0) && ready(victim, scene.pose, facing > 0);
/** How long a hit waits for its pictures before starting anyway (a file that never arrives shows the plain shapes). */
const LOAD_WAIT_MS = 8000;
const FLIGHT_ZOOM_FRAMES = 24; // the camera pulling back as the flight starts
type Hud = { phase: Game["phase"]; lives: number; survived: number; hit: DiHit | null; /** round 1367: the hits that took a stock, for the game-over card. */ deaths?: { hit: string; note: NonNullable<Hud["note"]> }[]; note: { key: MessageKey; values: Record<string, string | number>; good: boolean } | null; newBest: boolean };

function path(ctx: CanvasRenderingContext2D, points: [number, number][], upTo = points.length) {
  ctx.beginPath();
  points.slice(0, upTo).forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
  ctx.stroke();
}

/** An outline at a place in the game (feet at x, y), facing `dir`, `state` on `frame`. False if it isn't there. */
function figure(ctx: CanvasRenderingContext2D, who: string, state: string, frame: number, x: number, y: number, dir: 1 | -1, color: string): boolean {
  // The first set that has this move.
  const found = setWith(who, state);
  if (!found) return false;
  ctx.save();
  ctx.translate(sx(x), sy(y));
  ctx.scale(dir, 1);
  const drawn = paintFigure(ctx, found, who, state, frame, S / 4, color); // round 1041: painted from the game
  ctx.restore();
  return drawn; // nothing to paint on this frame: the caller's plain shape, not an empty place (round 1144)
}

function draw(ctx: CanvasRenderingContext2D, g: Game, now: number) {
  const STAGE = g.stage;
  fit(STAGE);
  const sharp = sharpen(ctx, W, H);
  ctx.clearRect(0, 0, W, H);
  const hit = g.hit;
  const scene = g.scene;
  const f = hit && g.phase !== "idle" ? framesAt(now - g.at) : 0;
  // The camera: close on the two fighters for the move and the freeze, pulling back to the whole stage as the flight
  // starts. Z 1 is the whole stage.
  let zoom = 1;
  let cx = W / 2;
  let cy = H / 2;
  if (hit && scene && (g.phase === "loading" || g.phase === "windup" || g.phase === "freeze" || g.phase === "flight")) {
    const mx = sx((scene.ax + hit.x0) / 2);
    const my = sy(9);
    const close = Math.max(1, Math.min(6, (W * 0.55) / (Math.max(30, Math.abs(scene.ax - hit.x0) + 22) * S)));
    const t = g.phase === "flight" ? Math.min(1, f / FLIGHT_ZOOM_FRAMES) : 0;
    const ease = t * t * (3 - 2 * t);
    zoom = close + (1 - close) * ease;
    cx = mx + (W / 2 - mx) * ease;
    cy = my + (H / 2 - my) * ease;
  }
  ctx.setTransform(sharp * zoom, 0, 0, sharp * zoom, sharp * (W / 2 - zoom * cx), sharp * (H / 2 - zoom * cy));
  const line = (w: number) => w / zoom;
  // The stage as the game draws it (round 1044), under the blast lines; its outline below when there's no picture.
  const stageKey = STAGE_KEYS.find((k) => STAGES[k] === STAGE) ?? "fd";
  const art = drawStageArt(ctx, stageKey, sx, sy);

  // The blast lines: past them is a KO.
  ctx.strokeStyle = "rgba(255,90,79,0.7)";
  ctx.lineWidth = line(2);
  ctx.setLineDash([8 / zoom, 6 / zoom]);
  ctx.strokeRect(sx(STAGE.left), sy(STAGE.top), (STAGE.right - STAGE.left) * S, (STAGE.top - STAGE.bottom) * S);
  ctx.setLineDash([]);
  // The stage: its real shape and platforms from the game (round 1034, lib/stageDraw.ts; a slab before). The flights
  // still only count the blast lines: the platforms aren't landed on.
  const shape = STAGE_SHAPES[stageKey];
  if (shape && !art) drawStage(ctx, shape, sx, sy, line, undefined, movingPlatforms(stageKey));
  if (!hit || g.phase === "idle") return;

  // The attacker: their move up to the frame it hits, held through the freeze, then the rest of it.
  const face = hit.facing;
  // Still loading: standing once their standing pictures are here (not a flat shape that pops into the picture).
  if (scene && (g.phase !== "loading" || ready(scene.attacker, "Wait", face < 0))) {
    // Frames into the move (the wind-up starts with the attacker standing, LEAD_FRAMES; still loading: standing too).
    const into = g.phase === "loading" ? -1 : g.phase === "windup" ? f - LEAD_FRAMES : 0;
    const frame = g.phase === "windup" ? Math.min(scene.hit, into + 1) : g.phase === "freeze" ? scene.hit : scene.hit + f;
    const drawn = into >= 0 && frame <= scene.frames ? figure(ctx, scene.attacker, scene.state, frame, scene.ax, scene.ay, scene.facing, "#ff6b5e") : figure(ctx, scene.attacker, "Wait", loopFrame(figs[scene.attacker] ?? killFigs[scene.attacker], "Wait"), scene.ax, scene.ay, scene.facing, "#ff6b5e");
    if (!drawn && g.phase !== "loading") {
      ctx.fillStyle = "#ff6b5e";
      ctx.fillRect(sx(scene.ax) - 9, sy(scene.ay) - 34, 18, 34);
    }
    // Samus's Charge Shot, flying in.
    if (scene.shot && (g.phase === "windup" || g.phase === "freeze")) {
      const k = g.phase === "windup" ? into + 1 - scene.hit : scene.windup - scene.hit;
      if (k >= 0) {
        ctx.fillStyle = "rgba(255, 220, 120, 0.9)";
        ctx.beginPath();
        ctx.arc(sx(scene.shot.x + scene.shot.vx * k), sy(scene.shot.y), scene.shot.radius * S, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  if (g.phase === "freeze") {
    // The way the hit sends (before any DI), and the held direction.
    const a = ((hit.move.angle === 361 ? 44 : hit.move.angle) * Math.PI) / 180;
    const dirX = Math.cos(a) * face;
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = line(3);
    ctx.setLineDash([6 / zoom, 6 / zoom]);
    ctx.beginPath();
    ctx.moveTo(sx(hit.x0), sy(8));
    ctx.lineTo(sx(hit.x0) + (dirX * 90) / zoom, sy(8) - (Math.sin(a) * 90) / zoom);
    ctx.stroke();
    ctx.setLineDash([]);
    if (g.stick.x || g.stick.y) {
      ctx.strokeStyle = "#ffd447";
      ctx.lineWidth = line(4);
      ctx.beginPath();
      ctx.moveTo(sx(hit.x0), sy(8));
      ctx.lineTo(sx(hit.x0) + (g.stick.x * 30) / zoom, sy(8) - (g.stick.y * 30) / zoom);
      ctx.stroke();
    }
  }
  let px = hit.x0;
  let py = 0;
  if (g.solved && g.phase !== "freeze") {
    const mine = g.solved.mine.points;
    const upTo = g.phase === "flight" ? Math.min(mine.length, f + 1) : mine.length;
    ctx.lineWidth = line(2);
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.setLineDash([5 / zoom, 6 / zoom]);
    path(ctx, g.solved.none.points);
    ctx.setLineDash([]);
    ctx.lineWidth = line(3);
    ctx.strokeStyle = g.solved.mine.ko && g.phase !== "flight" ? "#ff5a4f" : "#ffd447";
    path(ctx, mine, upTo);
    [px, py] = mine[upTo - 1];
  }
  // You: standing until the hit, then in the hit pose the game picks, shaking through the freeze (flashing), then
  // tumbling along the launch.
  const you: 1 | -1 = face === 1 ? -1 : 1;
  const calm = lessMotion(); // no flashing or shaking for someone who asked for less motion (round 1349)
  const color = g.phase === "freeze" && (calm || Math.floor(f / 3) % 2) ? "#ffffff" : "#ffd447";
  let drawn = false;
  if (scene) {
    if (g.phase === "windup" || g.phase === "loading") drawn = figure(ctx, g.victim, "Wait", loopFrame(figs[g.victim] ?? killFigs[g.victim], "Wait"), hit.x0, 0, you, color);
    else if (g.phase === "freeze") drawn = figure(ctx, g.victim, scene.pose, 1, hit.x0 + (calm ? 0 : f % 2 ? 0.6 : -0.6), 0, you, color);
    else drawn = figure(ctx, g.victim, scene.pose, 1 + (g.phase === "flight" ? f : 999), px, py, you, color);
  }
  if (!drawn) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sx(px), sy(py + 8), 9 / zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  // The freeze running out (on the screen, not in the game).
  if (g.phase === "freeze") {
    ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
    const left = Math.max(0, 1 - f / FREEZE_FRAMES);
    ctx.fillStyle = "#ffd447";
    ctx.fillRect(W / 2 - 72, H - 14, 144 * left, 6);
  }
}

/** After the last life, how long before a key or a controller button starts again. */
const OVER_WAIT_MS = 700;

export default function DiSurvival() {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  // Round 1625: remembered in this browser, as the tech chase remembers who you play.
  const [victimStored, setVictim] = useStoredState("arcade.di.victim", "fox");
  const victim: Victim = (DI_VICTIMS as readonly string[]).includes(victimStored) ? (victimStored as Victim) : "fox";
  useLinkPick(DI_VICTIMS, setVictim); // ?as=fox (round 1696)
  const [stageStored, setStage] = useStoredState("arcade.di.stage", "fd");
  const stage: StageKey = (STAGE_KEYS as readonly string[]).includes(stageStored) ? (stageStored as StageKey) : "fd";
  // Set to go on from a result early (round 1019); the frame loop reads it.
  const skip = useRef(false);
  // When the last score appeared (round 1625): a press meant for the game a moment before mustn't start a new one.
  const overAt = useRef(0);
  const canStart = () => game.current.phase === "idle" || (game.current.phase === "over" && performance.now() - overAt.current > OVER_WAIT_MS);
  const goOn = () => {
    const g = game.current;
    if (g.phase === "result" && performance.now() - g.at > SKIP_AFTER_MS) skip.current = true;
  };
  const game = useRef<Game>({ phase: "idle", hit: null, scene: null, at: 0, solved: null, stick: { x: 0, y: 0 }, analog: false, used: { x: 0, y: 0 }, lives: LIVES, survived: 0, victim: "fox", stage: STAGES.fd });
  useEffect(() => need(victim), [victim]);
  // The stage remembered from last time is the one drawn before Play.
  useEffect(() => {
    if (game.current.phase === "idle") game.current.stage = STAGES[stage];
  }, [stage]);
  const held = useRef(new Set<string>());
  // Round 1357: a best for each character, and the highest of them for the Arcade page.
  const [allBestStored, setAllBest] = useStoredState("arcade.di.best", "0");
  const allBestRef = useRef(0);
  useEffect(() => {
    allBestRef.current = Number(allBestStored) || 0;
  }, [allBestStored]);
  const [bestStored, setBest] = useStoredState(`arcade.di.best.${victim}`, "0");
  const best = Number(bestStored) || 0;
  const bestRef = useRef(best);
  useEffect(() => {
    bestRef.current = best;
  }, [best]);
  const [hud, setHud] = useState<Hud>({ phase: "idle", lives: LIVES, survived: 0, hit: null, note: null, newBest: false });
  const [holding, setHolding] = useState("·");

  const readStick = useCallback(() => {
    const k = held.current;
    const stick = { x: (k.has("right") ? 1 : 0) - (k.has("left") ? 1 : 0), y: (k.has("up") ? 1 : 0) - (k.has("down") ? 1 : 0) };
    game.current.stick = stick;
    game.current.analog = false;
    setHolding(arrow(stick));
  }, []);

  // A hit chosen ahead of when it's played (round 1106), so its attacker's pictures download meanwhile: the first one
  // as the page opens, each next one while the result is read.
  const queued = useRef<{ victim: Victim; stage: Stage; survived: number; hit: DiHit; scene: HitScene | null } | null>(null);
  const deal = useCallback((who: Victim, on: Stage, survived: number) => {
    const hit = dealHit(Math.random, who, survived, on);
    // The move as it's shown (round 977): first its startup, then the freeze.
    const scene = hitScene(hit.move.key, who, hit.x0, hit.facing, launchAngle(hit.move, hit.facing), hit.percent, Math.random);
    if (scene) need(scene.attacker);
    queued.current = { victim: who, stage: on, survived, hit, scene };
  }, []);
  useEffect(() => deal(victim, STAGES[stage], 0), [deal, victim, stage]);

  /** Starts a chosen hit's wind-up (or its freeze, for a move with none). */
  const begin = useCallback((now: number) => {
    const g = game.current;
    const phase = g.scene ? "windup" : "freeze";
    Object.assign(g, { phase, at: now, solved: null });
    setHud((h) => ({ ...h, phase, hit: g.hit, note: null }));
  }, []);

  const nextHit = useCallback((now: number) => {
    const g = game.current;
    const q = queued.current;
    if (!q || q.victim !== g.victim || q.stage !== g.stage || q.survived !== g.survived) deal(g.victim, g.stage, g.survived);
    const { hit, scene } = queued.current!;
    queued.current = null;
    Object.assign(g, { hit, scene, at: now, solved: null });
    // Both fighters' pictures first: the attacker's move, and you standing and in the pose the hit puts you in.
    if (!scene || hitReady(scene, g.victim, hit.facing)) begin(now);
    else {
      g.phase = "loading";
      setHud((h) => ({ ...h, phase: "loading", hit, note: null }));
    }
  }, [begin, deal]);

  const playArea = useRef<HTMLDivElement>(null);
  const start = useCallback(() => {
    // On a phone, the picture and the pad in view together (round 980).
    playArea.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    game.current = { phase: "idle", hit: null, scene: null, at: 0, solved: null, stick: game.current.stick, analog: game.current.analog, used: { x: 0, y: 0 }, lives: LIVES, survived: 0, victim, stage: STAGES[stage] };
    setHud({ phase: "freeze", lives: LIVES, survived: 0, hit: null, note: null, newBest: false });
    nextHit(performance.now());
  }, [nextHit, stage, victim]);

  // When the page was left by a link: Next keeps it and starts the frame loop again when you come back, so the game waits,
  // as it does for a hidden tab. All the time away used to be judged at once, and a life was gone.
  const leftAt = useRef<number | null>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    if (leftAt.current !== null && game.current.phase !== "idle") game.current.at += performance.now() - leftAt.current;
    // Scrolled out of sight the game keeps going, but isn't drawn (round 1060).
    const view = watchShown(ctx.canvas);
    let id = requestAnimationFrame(function frame(now) {
      const g = game.current;
      const f = framesAt(now - g.at);
      if (g.phase === "loading" && g.scene && (hitReady(g.scene, g.victim, g.hit?.facing ?? 1) || now - g.at > LOAD_WAIT_MS)) {
        begin(now);
      } else if (g.phase === "windup" && g.scene && f >= LEAD_FRAMES + g.scene.windup) {
        // The move lands: the freeze starts.
        g.phase = "freeze";
        g.at = now;
        setHud((h) => ({ ...h, phase: "freeze" }));
      } else if (g.phase === "freeze" && g.hit && f >= FREEZE_FRAMES) {
        // The stick is read as the freeze ends, as the game reads it on the last frame of hitlag.
        g.solved = resolveHit(g.hit.move, g.hit.percent, g.victim, g.hit.x0, g.hit.facing, g.stick, g.stage, g.analog);
        // What was held then is what the result names (round 987: letting go during the flight showed "·").
        g.used = heard(g);
        g.phase = "flight";
        g.at = now;
        setHud((h) => ({ ...h, phase: "flight" }));
      } else if (g.phase === "flight" && g.solved && f >= Math.min(g.solved.mine.points.length, FPS * 3)) {
        const s = g.solved;
        g.phase = "result";
        g.at = now;
        if (s.mine.ko) g.lives--;
        else g.survived++;
        if (g.lives > 0) deal(g.victim, g.stage, g.survived); // the next hit's pictures, while this result is read
        const note: NonNullable<Hud["note"]> = s.mine.ko
          ? { key: "history.arcade.di.r.died", values: { zone: s.mine.ko, arrow: arrow(s.best.stick), you: arrow(g.used) }, good: false }
          : { key: passedTopAlive(s.mine, g.stage) ? "history.arcade.di.r.livedTop" : "history.arcade.di.r.lived", values: { deg: Math.abs(Math.round(s.turned)), you: arrow(g.used) }, good: true };
        const died = s.mine.ko && g.hit ? [{ hit: `${g.hit.move.by}: ${g.hit.move.name} · ${g.hit.percent}%`, note }] : [];
        setHud((h) => ({ ...h, phase: "result", lives: g.lives, survived: g.survived, note, deaths: [...(h.deaths ?? []), ...died] }));
      } else if (g.phase === "result" && (now - g.at > RESULT_MS || skip.current)) {
        skip.current = false;
        if (g.lives > 0) nextHit(now);
        else {
          g.phase = "over";
          overAt.current = now;
          const newBest = g.survived > bestRef.current;
          if (newBest) setBest(String(g.survived));
          if (g.survived > allBestRef.current) setAllBest(String(g.survived));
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
  }, [begin, deal, nextHit, setBest, setAllBest]);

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
    // Round 1349: leaving the window lets every key go (a key held while switching away never sent its release, so
    // that direction stayed held for the next hit), and the game waits while the tab is hidden.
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

  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${t("history.arcade.di.shareText", { n: hud.survived })}\nhttps://smashy.gg/arcade/di`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };
  // A controller (round 1358): its stick is the stick, at any angle, read as the game reads one; any button starts or goes on.
  const padOn = usePad((now, was) => {
    if (now.x !== was.x || now.y !== was.y) {
      const stick = { x: now.x, y: now.y };
      game.current.stick = stick;
      game.current.analog = true;
      setHolding(arrow(touchStick(stick)));
    }
    if (padEdges(now, was).any) {
      const p = game.current.phase;
      if (p === "result") goOn();
      else if (canStart()) start();
    }
  });
  // The on-screen stick (round 985, Matthew: "a DI joystick", any angle), read as the game reads a controller. Since
  // round 988 (Matthew: "shows the joystick when you tap anywhere on screen and can control it from there, disappearing
  // when you let go") it appears where the thumb lands on the picture: how far the thumb has moved from there is the
  // stick, and letting go holds nothing and hides it.
  const knob = useRef<HTMLSpanElement>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const [stickAt, setStickAt] = useState<{ x: number; y: number } | null>(null);
  const setStick = (stick: Stick, kx: number, ky: number) => {
    game.current.stick = stick;
    game.current.analog = true;
    setHolding(arrow(touchStick(stick)));
    if (knob.current) knob.current.style.transform = `translate(${kx}px, ${ky}px)`;
  };
  const REACH = 48; // pixels from the centre to the rim: the knob's full tilt
  const BASE = 72; // the stick's half width, to keep it inside the picture
  const touchDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = game.current.phase;
    if (p === "idle" || p === "over" || (e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    // A tap during a result goes on to the next hit, and the stick still appears for it.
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
  const letGo = () => {
    origin.current = null;
    setStickAt(null);
    setStick({ x: 0, y: 0 }, 0, 0);
  };
  const noteText = (n: NonNullable<Hud["note"]>) => t(n.key, "zone" in n.values ? { ...n.values, zone: t(ZONE[n.values.zone as "top" | "side" | "bottom"]) } : n.values);
  const idle = hud.phase === "idle" || hud.phase === "over";

  // Round 972: the character and the stage are picked above the screen (locked while playing); over the screen only
  // the Play button, or the score; the instructions are folded under "How to play".
  const pickStage = (k: StageKey) => {
    setStage(k);
    if (game.current.phase !== "windup" && game.current.phase !== "freeze" && game.current.phase !== "flight") game.current.stage = STAGES[k];
  };
  return (
    <div className="flex flex-col gap-3" style={{ "--tile": GAME_LOOK.di.color } as React.CSSProperties}>
      <div className="flex flex-col gap-3">
        <Picker label={t("history.arcade.di.victim")} options={DI_VICTIMS.map((v) => ({ key: v, label: characterName("melee", v) ?? v, icon: stockIconUrl({ game: "melee", character: v }), tile: cssTile(v) }))} value={victim} onPick={setVictim} locked={!idle} token="P1" />
        <Picker label={t("history.arcade.di.stage")} options={STAGE_KEYS.map((k) => ({ key: k, label: STAGES[k].name }))} value={stage} onPick={pickStage} locked={!idle} />
        <GameOptions>
          <DetailSwitch />
        </GameOptions>
      </div>
      <GameStage ratio={W / H} playing={!idle} bar={
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
          <span>{t("history.arcade.di.survived", { n: hud.survived })}</span>
          <Stocks icon={stockIconUrl({ game: "melee", character: victim })} left={hud.lives} total={LIVES} label={t("history.arcade.tech.lives", { n: hud.lives })} />
          <span className="text-muted">{t("history.arcade.hl.best", { n: best })}</span>
        </div>
      }>
      <div ref={playArea} className="arcade-play-area flex flex-col gap-3">
      <p className="touch-only text-meta text-muted">{t("history.arcade.di.touch")}</p>
      {/* The picture holds the page still only while a hit is on (the stick is dragged there). Before Play and after
          the last life, a thumb on it scrolls the page like anywhere else: on a phone it fills a third of the screen,
          and a swipe up on it to reach Play did nothing (round 1021, iPhone simulator). */}
      <div className={`arcade-stage-screen card relative select-none overflow-hidden ${idle ? "" : "touch-none"}`} onPointerDown={touchDown} onPointerMove={touchMove} onPointerUp={letGo} onPointerCancel={letGo}>
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />
        {stickAt && (
          <div aria-hidden="true" className={`arcade-stick ${holding !== "·" ? "arcade-stick-on" : ""}`} style={{ left: stickAt.x, top: stickAt.y }}>
            <span ref={knob} className="arcade-stick-knob">{holding !== "·" ? holding : ""}</span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-col items-center gap-2 px-3 text-center" role="status">
          {!idle && hud.hit && (
            <p className="badge border border-line bg-overlay px-3 py-1 text-sm">
              {hud.hit.move.by}: {hud.hit.move.name} · {t("history.arcade.di.at", { n: hud.hit.percent })}
              {hud.phase === "freeze" && <span className="ml-2 font-bold text-brand">{t("history.arcade.di.hold")} {holding}</span>}
            </p>
          )}
          {hud.phase === "result" && hud.note && (
            <div key={`${hud.survived}-${hud.lives}`} className="arcade-pop flex flex-col items-center gap-1">
              <p className={`badge border bg-overlay px-3 py-1 text-sm ${hud.note.good ? "border-success text-success" : "border-danger"}`}>{noteText(hud.note)}</p>
              {/* How long it stays up, and how to go on sooner (round 1019). */}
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
                {/* round 1367: what took each stock, and the DI that would have lived. */}
                <ul className="flex max-w-md flex-col gap-1 text-left text-meta">
                  {(hud.deaths ?? []).map((d, i) => (
                    <li key={i}><span className="font-semibold">{d.hit}</span> <span className="text-white/75">{noteText(d.note)}</span></li>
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
          <li>{t("history.arcade.di.tip")}</li>
          <li className="text-meta text-muted">{t("history.arcade.di.maths")}</li>
          <li className="text-meta text-muted">{t("history.arcade.di.outlines")}</li>
          <li className="text-meta text-muted">{t("history.arcade.di.note")}</li>
          <li className="text-meta text-muted">{t("history.arcade.di.stickNote")}</li>
        </ul>
      </details>
    </div>
  );
}
