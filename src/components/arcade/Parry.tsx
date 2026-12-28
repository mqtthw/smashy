"use client";
// The parry trainer (the Arcade, lib/parry.ts has the rules; round 1381), Ultimate's first trainer: hold shield, and
// let go just before an attack hits, so it lands on the first frames of the shield drop. Drawn from the game: both
// fighters' outlines are traced from Ultimate's own models and animations (tools/ultimate-files), standing, shielding,
// dropping shield, taking the hit on shield or on the body, and the attack, at the game's 60 frames a second. Round
// 1417: the shield bubble is the game's own picture (ef_cmn_shield00), size (fighter_param.prc shield_radius) and player 2
// color (effect.prc); which bone it follows is set in the game's code, so it's centered on the hip (Matthew's pick,
// and the note says it's a guess). A strip under the floor shows the frames before the hit, the parry window, and where you let go.
// Round 1416: a parry and a hit on the body play the game's own effects (lib/ultEffects.ts) where the move meets the
// defender; where on the body the game puts a hit's is set in its code, so it sits at the defender's front, chest high.
// The parry's flash (round 1448) is placed as the game's shared fighter scripts place it, on the Throw bone.
// Half speed (round 1382, as the tech chase has it): the game's clock runs at half rate, so the window lasts twice as
// long in real time; a half-speed round is practice and keeps no best score.
// Round 1674 (Matthew: yes to making the trainer match its video): Detailed is what it starts on, on Battlefield, with
// fighters painted twice as sharp. Each attack downloads only the poses it shows, and the next one's come while this
// one's result is up.
import GameStage from "@/components/arcade/GameStage";
import { drawFrameAt } from "@/lib/frameLoop";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { Pips, Reveal } from "@/components/arcade/ArcadeBits";
import { EndCard, GoButton, SAID, StartCard, useBackFromAway } from "@/components/arcade/TrainerCards";
import { usePad } from "@/components/arcade/usePad";
import { showToast } from "@/components/ui/Toaster";
import { characterName } from "@/lib/characters";
import { useT } from "@/lib/i18n/client";
import { figuresReady, loadOutlines, loopFrame, paintFigure, type Outlines } from "@/lib/outlines";
import { drawUltStage, ultStage } from "@/lib/ultStage";
import { stageDetail } from "@/lib/stageDraw";
import { ultScale } from "@/lib/ultScale.data";
import { PARRY_ROUND, attackFrame, judgeParry, nextAttack, type ParryPick, type ParryResult, type ParryWho } from "@/lib/parry";
import { PARRY_CAST, PARRY_WINDOW } from "@/lib/parry.data";
import { PARRY_HITBOXES } from "@/lib/parryHitboxes.data";
import { PARTNER_DELAY } from "@/lib/ultIntangible";
import { drawFx, drawMoveFx, loadFx, loadMoveFx, type Fx, type MoveFx } from "@/lib/ultEffects";
import { useStoredState } from "@/lib/useStoredState";
import { sharpen } from "@/lib/sharpCanvas";

const W = 480;
const H = 300;
const FLOOR = H - 64;
const PLAIN = "#e8ecff";
const PARRIED = "#ffd166";
const HURT = "#ff5a4f";
/** From holding shield to the attack starting: long enough to settle, never the same, so it can't be counted. */
const WAIT_MIN = 700;
const WAIT_SPREAD = 900;
/** How high the effects sit (game units above the floor): about chest high on these fighters. */
const FX_HEIGHT = 8;

/** What an attack shows of each fighter: the attacker's stand and move, the defender's stand, shield and being hit. */
const SHIELDING = ["Wait", "GuardOn", "Guard", "GuardOff", "GuardDamage", "Damage"];
const shown = (p: ParryPick) => [["Wait", PARRY_CAST[p.attacker].moves[p.move]!.state], SHIELDING];
const filesFor = (p: ParryPick) => Promise.all([loadOutlines(p.attacker, "ultimate/parry"), loadOutlines(p.defender, "ultimate/parry")]);
/** How long an attack waits for Battlefield's picture before starting without it. */
const STAGE_WAIT = 2500;

type Phase = "loading" | "ready" | "holding" | "attack" | "done";
type Verdict = { result: ParryResult; gap: number | null; drop: number | null };
type Live = { phase: Phase; holdAt: number | null; startAt: number | null; dropAt: number | null; verdict: Verdict | null; hitAt: number | null };
const fresh = (): Live => ({ phase: "loading", holdAt: null, startAt: null, dropAt: null, verdict: null, hitAt: null });

/** A state's frame `ms` after it began (1: its first), held on its last frame. */
const since = (ms: number, frames: number) => Math.min(frames, drawFrameAt(ms) + 1);

/** Hitbox bubbles: [radius, across, up] or with a second end [.., across2, up2], game units from the attacker's feet. */
function drawHitboxes(ctx: CanvasRenderingContext2D, boxes: number[][] | undefined, ax: number, k: number) {
  if (!boxes) return;
  ctx.save();
  ctx.fillStyle = "rgba(255,48,48,0.42)";
  ctx.strokeStyle = "rgba(255,120,120,0.95)";
  ctx.lineWidth = 1.5;
  for (const [r, x, y, x2 = x, y2 = y] of boxes) {
    const [px, py, qx, qy, rad] = [ax + x * k, FLOOR - y * k, ax + x2 * k, FLOOR - y2 * k, r * k];
    const turn = Math.atan2(qy - py, qx - px);
    ctx.beginPath();
    ctx.arc(px, py, rad, turn + Math.PI / 2, turn - Math.PI / 2);
    ctx.arc(qx, qy, rad, turn - Math.PI / 2, turn + Math.PI / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

const GUARDING = new Set(["Guard", "GuardOn", "GuardDamage"]);

/** The defender's state, frame and color at time `now`: hit, letting go, shield taking the hit, shielding, or standing. */
function defenderAt(d: (typeof PARRY_CAST)[ParryWho], file: Outlines | null, s: Live, now: number): [string, number, string] {
  const r = s.verdict?.result;
  let dState = "Wait";
  let dFrame = loopFrame(file, "Wait");
  let dColor = PLAIN;
  if (r === "early" && s.hitAt !== null && now >= s.hitAt) {
    [dState, dFrame, dColor] = ["Damage", since(now - s.hitAt, d.frames.Damage), HURT];
    if (now - s.hitAt > (d.frames.Damage * 1000) / 60) [dState, dFrame] = ["Wait", loopFrame(file, "Wait")];
  } else if (s.dropAt !== null && now >= s.dropAt) {
    [dState, dFrame] = ["GuardOff", since(now - s.dropAt, d.frames.GuardOff)];
    if (r === "parry" && s.hitAt !== null && now >= s.hitAt) dColor = PARRIED;
    if (now - s.dropAt > (d.frames.GuardOff * 1000) / 60) [dState, dFrame] = ["Wait", loopFrame(file, "Wait")];
  } else if (r === "shield" && s.hitAt !== null && now >= s.hitAt && now - s.hitAt < (d.frames.GuardDamage * 1000) / 60) {
    [dState, dFrame, dColor] = ["GuardDamage", since(now - s.hitAt, d.frames.GuardDamage), PLAIN];
  } else if (s.holdAt !== null && now >= s.holdAt) {
    const on = (d.frames.GuardOn * 1000) / 60;
    [dState, dFrame, dColor] = now - s.holdAt < on ? ["GuardOn", since(now - s.holdAt, d.frames.GuardOn), PLAIN] : ["Guard", loopFrame(file, "Guard"), PLAIN];
  }
  return [dState, dFrame, dColor];
}

function draw(ctx: CanvasRenderingContext2D, pick: ParryPick, files: [Outlines | null, Outlines | null], s: Live, now: number, color: string, fx: { parry: MoveFx | null; hit: Fx | null; bubble: Fx | null; move: MoveFx | null }) {
  const a = PARRY_CAST[pick.attacker];
  const d = PARRY_CAST[pick.defender];
  const move = a.moves[pick.move]!;
  // Where the two stand: the defender's shield pose meets the move's reach on its hitting frame.
  // Round 1510: each fighter at the game's own size for it (fighter_param.prc scale, lib/ultScale.data.ts). The
  // pictures, the reach and shield pose measured on them, the bones the bubble and flash sit on, and the hitboxes are
  // at the model's size, so each is multiplied by its fighter's. The bubble's radius is the game's shield_radius as it
  // is (whether the game also sizes it by the fighter wasn't read).
  const sA = ultScale(pick.attacker);
  const sD = ultScale(pick.defender);
  const apart = move.reach * sA + d.guard * sD - 1.5;
  const k = Math.min(7, (W - 60) / (apart + 34));
  const ax = W / 2 - (apart / 2) * k;
  const dx = ax + apart * k;
  sharpen(ctx, W, H);
  ctx.clearRect(0, 0, W, H);
  const pic = stageDetail() ? ultStage("battlefield-close") : null;
  if (pic) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#1b2350");
    sky.addColorStop(1, "#4a5488");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    drawUltStage(ctx, pic, W / 2, FLOOR, k);
    // Dimmed behind the fighters so they stand out, and more behind the words at the top and the strip at the bottom.
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, "rgba(8,8,30,0.72)");
    shade.addColorStop(0.3, "rgba(8,8,30,0.45)");
    shade.addColorStop(FLOOR / H - 0.02, "rgba(8,8,30,0.4)");
    shade.addColorStop(FLOOR / H, "rgba(8,8,30,0.1)"); // the floor they stand on stays bright
    shade.addColorStop(0.86, "rgba(8,8,30,0.8)");
    shade.addColorStop(1, "rgba(8,8,30,0.88)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = "rgba(190,200,255,0.5)";
    ctx.fillRect(24, FLOOR, W - 48, 3);
  }

  // The attacker: standing, then the move, then standing again.
  let aState = "Wait";
  let aFrame = loopFrame(files[0], "Wait");
  if (s.startAt !== null) {
    const f = attackFrame(now - s.startAt);
    if (f <= move.frames) [aState, aFrame] = [move.state, f];
  }
  // The defender: hit, letting go, shield taking the hit, shielding, or standing.
  const r = s.verdict?.result;
  const [dState, dFrame, dColor] = defenderAt(d, files[1], s, now);
  const scaleA = (k * sA) / (files[0]?.unit ?? 4);
  const scaleD = (k * sD) / (files[1]?.unit ?? 4);
  ctx.save();
  ctx.translate(ax, FLOOR);
  paintFigure(ctx, files[0], `parry:${pick.attacker}`, aState, Math.max(1, aFrame), scaleA, PLAIN);
  ctx.restore();
  // The move's cues (round 1423; round 1427, Matthew: "What is important is the smash attack spark as a visual cue and
  // the ground poof"): the game's smash charge spark and ground dust, on the frames and bones the move's script puts
  // them. The move's other effects gave way to its hitboxes, drawn after the defender.
  if (aState === move.state) drawMoveFx(ctx, fx.move, aFrame, ax, FLOOR, k * sA);
  ctx.save();
  ctx.translate(dx, FLOOR);
  ctx.scale(-1, 1);
  paintFigure(ctx, files[1], `parry:${pick.defender}`, dState, Math.max(1, dFrame), scaleD, dColor);
  ctx.restore();
  // The shield bubble while shielding: full size (the trainer's shield is never worn down), over the fighter as added light.
  // Yoshi shields inside his egg instead (round 1473), drawn with his model, so he gets no bubble.
  if (d.shield && pick.defender !== "yoshi" && GUARDING.has(dState)) {
    drawFx(ctx, fx.bubble, 0, dx - d.shield.x * sD * k, FLOOR - d.shield.y * sD * k, 2 * d.shield.r * k);
  }
  // Ice Climbers' Nana (round 1506) shields too: the same bubble round her, 3 units behind Popo (the game's
  // nana_pos_x_offset), going up and down as he did 6 frames before (nana_delay, lib/ultIntangible.ts PARTNER_DELAY).
  const lag = PARTNER_DELAY[pick.defender];
  if (d.shield && lag !== undefined && GUARDING.has(defenderAt(d, files[1], s, now - (lag * 1000) / 60)[0])) {
    drawFx(ctx, fx.bubble, 0, dx - (d.shield.x * sD - 3) * k, FLOOR - d.shield.y * sD * k, 2 * d.shield.r * k);
  }
  // The move's hitboxes on this frame (round 1427): red bubbles, a stretched one as a capsule.
  if (aState === move.state) drawHitboxes(ctx, PARRY_HITBOXES[pick.attacker]?.[pick.move]?.[aFrame], ax, k * sA);
  // The game's effect where the move meets the defender: the parry's, or a hit's.
  if (s.hitAt !== null && now >= s.hitAt && r === "early") {
    drawFx(ctx, fx.hit, Math.floor(((now - s.hitAt) * 60) / 1000), dx - d.guard * sD * k, FLOOR - FX_HEIGHT * k, k);
  }
  // Round 1448: the parry's flash where the game's shared fighter scripts put it, on the defender's Throw bone with no
  // turn (lua2cpp_common.nro: sys_just_shield on "throw"), so its streaks lie flat to the floor; drawn as movefx.py
  // common draws a shared effect, facing the attacker.
  if (s.hitAt !== null && now >= s.hitAt && r === "parry" && d.shield) {
    ctx.save();
    ctx.translate(dx - d.shield.fx * sD * k, FLOOR - d.shield.fy * sD * k);
    ctx.scale(-1, 1);
    drawMoveFx(ctx, fx.parry, Math.floor(((now - s.hitAt) * 60) / 1000) + 1, 0, 0, k * sD);
    ctx.restore();
  }

  // The ten frames up to the hit, and one after: the parry window is the last five up to and including the hit.
  const first = move.hit - 9;
  const cells = 11;
  const cw = 30;
  const x0 = (W - cells * cw) / 2;
  const y0 = H - 40;
  for (let i = 0; i < cells; i++) {
    const frame = first + i;
    const inWindow = frame <= move.hit && move.hit - frame < PARRY_WINDOW;
    ctx.fillStyle = frame === move.hit ? "#ffffff" : inWindow ? color : "rgba(255,255,255,0.14)";
    ctx.fillRect(x0 + i * cw + 1, y0, cw - 2, 14);
  }
  if (s.verdict && s.verdict.drop !== null) {
    const at = Math.max(-0.5, Math.min(cells - 0.5, s.verdict.drop - first));
    ctx.fillStyle = s.verdict.result === "parry" ? PARRIED : HURT;
    ctx.beginPath();
    ctx.moveTo(x0 + (at + 0.5) * cw, y0 + 17);
    ctx.lineTo(x0 + (at + 0.5) * cw - 6, y0 + 27);
    ctx.lineTo(x0 + (at + 0.5) * cw + 6, y0 + 27);
    ctx.fill();
  }
}

/**
 * Draws what the attack is about to need, too faint to see (round 1674): the first draw from a big picture stood a slow
 * phone still for a tenth of a second, just as the spark came up. Done as the shield goes up, before the attack starts.
 */
function warm(ctx: CanvasRenderingContext2D, pick: ParryPick, files: [Outlines | null, Outlines | null], fx: { parry: MoveFx | null; hit: Fx | null; move: MoveFx | null }) {
  const move = PARRY_CAST[pick.attacker].moves[pick.move]!;
  ctx.save();
  ctx.globalAlpha = 0.004;
  ctx.translate(W / 2, FLOOR);
  for (const f of new Set([1, move.hit, move.frames])) paintFigure(ctx, files[0], `parry:${pick.attacker}`, move.state, f, 1.5, PLAIN);
  for (const state of ["GuardOff", "Damage"]) paintFigure(ctx, files[1], `parry:${pick.defender}`, state, 1, 1.5, PLAIN);
  drawMoveFx(ctx, fx.move, (fx.move?.at.findIndex((cell) => cell >= 0) ?? -1) + 1, 0, 0, 5);
  drawMoveFx(ctx, fx.parry, 1, 0, 0, 5);
  drawFx(ctx, fx.hit, 0, 0, 0, 5);
  ctx.restore();
}

export default function Parry() {
  const t = useT();
  const look = GAME_LOOK.parry;
  const [started, setStarted] = useState(false);
  const [pick, setPick] = useState<ParryPick | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [asked, setAsked] = useState(0);
  const [results, setResults] = useState<{ pick: ParryPick; verdict: Verdict }[]>([]);
  const [over, setOver] = useState(false);
  const [before, setBefore] = useState(0); // the best when this round began (round 1625: "New best!")
  const [halfStored, setHalfStored] = useStoredState("arcade.parry.half", "");
  const half = halfStored === "1";
  const rate = useRef(1);
  useEffect(() => {
    rate.current = half ? 0.5 : 1;
  }, [half]);
  const [bestStored, setBest] = useStoredState("arcade.parry.best", "0");
  const best = Number(bestStored) || 0;
  // Read through a ref (round 1625): saving a new best must not run the last try's effect again, which dealt an 11th try.
  const bestNow = useRef(best);
  useEffect(() => {
    bestNow.current = best;
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live>(fresh());
  const waitMs = useRef(WAIT_MIN);
  // The attack already judged. Next keeps a page you leave and runs its effects again when you come back, which played the
  // attack again and added an 11th try.
  const judged = useRef<ParryPick | null>(null);
  // A try judged at half speed: the round keeps no best score, even switched back before its last try.
  const slowRun = useRef(false);
  const hits = useMemo(() => results.map((r) => r.verdict.result === "parry"), [results]);
  const score = hits.filter(Boolean).length;

  // The attack after this one, chosen early so its pictures are there by then (round 1674).
  const upcoming = useRef<ParryPick | null>(null);
  const begin = useCallback((last: ParryPick | null) => {
    setPick((last && upcoming.current) ?? nextAttack(Math.random, last ?? undefined));
    upcoming.current = null;
    setAsked((n) => (last ? n + 1 : 1));
    setPhase("loading");
  }, []);

  const decide = useCallback((p: ParryPick, drop: number | null, hitAt: number) => {
    const s = live.current;
    if (s.verdict) return;
    const { result, gap } = judgeParry(PARRY_CAST[p.attacker].moves[p.move]!.hit, drop);
    const verdict: Verdict = { result, gap, drop };
    s.verdict = verdict;
    s.hitAt = hitAt;
    judged.current = p;
    if (rate.current !== 1) slowRun.current = true;
    const counts = !slowRun.current;
    setResults((list) => {
      const next = [...list, { pick: p, verdict }];
      const got = next.filter((x) => x.verdict.result === "parry").length;
      if (next.length >= PARRY_ROUND && counts && got > bestNow.current) setBest(String(got));
      return next;
    });
  }, [setBest]);

  /** The shield button goes down (any key, the picture, a controller button). */
  const down = useCallback((at: number) => {
    const s = live.current;
    if (s.phase !== "ready") return;
    s.phase = "holding";
    s.holdAt = at * rate.current;
    s.dropAt = null;
    setPhase("holding");
  }, []);
  /** And comes up: before the attack, the shield just goes down again; during it, that's the let-go that counts. */
  const up = useCallback((at: number) => {
    const s = live.current;
    if (s.phase === "holding") {
      s.phase = "ready";
      s.holdAt = null;
      setPhase("ready");
    } else if (s.phase === "attack" && s.dropAt === null && !s.verdict) {
      s.dropAt = at * rate.current;
    }
  }, []);

  useEffect(() => {
    if (!pick) return;
    if (judged.current === pick) {
      // Left while the result was still playing: go straight to Next.
      live.current.phase = "done";
      setPhase("done");
      return;
    }
    // A new attack's state, set here and not where the attack is picked: until this effect runs, the last attack's
    // frame loop is still going, and it would take this one for its own.
    live.current = fresh();
    waitMs.current = WAIT_MIN + Math.random() * WAIT_SPREAD;
    let on = true;
    let raf = 0;
    let warmed = false;
    let files: [Outlines | null, Outlines | null] = [null, null];
    const fx: { parry: MoveFx | null; hit: Fx | null; bubble: Fx | null; move: MoveFx | null } = { parry: null, hit: null, bubble: null, move: null };
    loadMoveFx(pick.attacker, pick.move).then((f) => (fx.move = f));
    loadMoveFx("common", "parry").then((f) => (fx.parry = f));
    loadFx("hit").then((f) => (fx.hit = f));
    loadFx("bubble").then((f) => (fx.bubble = f));
    let loaded = false;
    let loadedAt = 0;
    if (stageDetail()) ultStage("battlefield-close");
    let ahead: [Outlines | null, Outlines | null] | null = null; // the next attack's, once this one is judged
    filesFor(pick).then((o) => {
      if (on) {
        files = o;
        loaded = true;
        loadedAt = performance.now();
      }
    });
    const move = PARRY_CAST[pick.attacker].moves[pick.move]!;
    const tick = (real: number) => {
      if (!on) return;
      // The game's clock: real time at the chosen speed (every time kept for this attack is on it).
      const now = real * rate.current;
      const s = live.current;
      const waited = performance.now() - loadedAt;
      if (s.phase === "loading" && loaded && figuresReady(files, waited, shown(pick)) && (!stageDetail() || waited > STAGE_WAIT || ultStage("battlefield-close"))) {
        s.phase = "ready";
        setPhase("ready");
      }
      // Shield held long enough: the attack starts.
      if (s.phase === "holding" && s.holdAt !== null && now - s.holdAt >= waitMs.current * rate.current) {
        s.phase = "attack";
        s.startAt = now;
        setPhase("attack");
      }
      if (s.phase === "attack" && s.startAt !== null) {
        const hitAt = s.startAt + ((move.hit - 1) * 1000) / 60;
        if (now >= hitAt && !s.verdict) decide(pick, s.dropAt === null ? null : attackFrame(s.dropAt - s.startAt), hitAt);
        if (attackFrame(now - s.startAt) > move.frames + 20) {
          s.phase = "done";
          setPhase("done");
        }
      }
      if (s.verdict && !upcoming.current) {
        const next = nextAttack(Math.random, pick);
        upcoming.current = next;
        filesFor(next).then((o) => (ahead = o));
        loadMoveFx(next.attacker, next.move);
      }
      if (ahead && upcoming.current && figuresReady(ahead, 0, shown(upcoming.current))) ahead = null;
      const ctx = canvas.current?.getContext("2d");
      if (ctx && loaded) draw(ctx, pick, files, s, now, look.color, fx);
      if (ctx && !warmed && s.phase === "holding") {
        warmed = true;
        warm(ctx, pick, files, fx);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      on = false;
      cancelAnimationFrame(raf);
    };
  }, [pick, decide, look.color]);

  // Any key (but Tab) is the shield button.
  useEffect(() => {
    if (!started || over) return;
    const ok = (e: KeyboardEvent) => !(e.key === "Tab" || e.key === "Enter" || e.metaKey || e.ctrlKey || e.altKey);
    const onDown = (e: KeyboardEvent) => {
      if (!ok(e) || live.current.phase === "done") return; // with the result up, Space is for Next (or a switch)
      e.preventDefault();
      if (!e.repeat) down(e.timeStamp);
    };
    const onUp = (e: KeyboardEvent) => ok(e) && up(e.timeStamp);
    const onPointerUp = (e: PointerEvent) => up(e.timeStamp);
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    // Leaving the window lets go: the key's own release never arrives, and the shield stayed up.
    const onBlur = () => up(performance.now());
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [started, over, down, up]);

  // A controller: any button is the shield button, read once a screen frame.
  const padOn = usePad((now, was, at) => {
    const [is, had] = [now.a || now.other, was.a || was.other];
    if (is && !had) down(at);
    else if (!is && had) up(at);
  });

  useBackFromAway(() => {
    if (!pick || live.current.phase !== "attack" || live.current.verdict) return;
    upcoming.current = null;
    setPick(nextAttack(Math.random, pick));
    setPhase("loading");
  });

  const restart = () => {
    slowRun.current = false;
    setBefore(best);
    setResults([]);
    setOver(false);
    begin(null);
  };
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${t(look.title)} ${score}/${results.length}\n${hits.map((a) => (a ? "🟩" : "🟥")).join("")}\nhttps://smashy.gg/arcade/parry`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };
  const name = (w: ParryWho) => characterName("ultimate", w) ?? w;
  const moveName = (p: ParryPick) => t(`history.arcade.mv.${p.move}`);
  const verdictText = (p: ParryPick, v: Verdict) => {
    const hit = PARRY_CAST[p.attacker].moves[p.move]!.hit;
    if (v.result === "parry") return v.gap === 0 ? t("history.arcade.pa.parryOn", { n: PARRY_WINDOW }) : t("history.arcade.pa.parry", { n: v.gap ?? 0, w: PARRY_WINDOW });
    if (v.result === "early") return v.drop !== null && v.drop < 1 ? t("history.arcade.pa.before", { hit }) : t("history.arcade.pa.early", { n: v.gap ?? 0, w: PARRY_WINDOW });
    return t("history.arcade.pa.late", { hit });
  };

  const style = { "--tile": look.color } as React.CSSProperties;
  const speed = (locked: boolean) => (
    <button type="button" className="arcade-toggle" aria-pressed={half} disabled={locked} onClick={() => setHalfStored(half ? "" : "1")} title={t("history.arcade.tech.half")}>
      <span aria-hidden="true" className="arcade-toggle-dot" />
      {t("history.arcade.tech.halfShort")}
    </button>
  );
  const practice = (
    <>
      {speed(false)}
      {half && <p className="basis-full text-meta text-muted">{t("history.arcade.tech.half")}</p>}
    </>
  );
  if (!started) {
    return (
      <StartCard style={style} how={t("history.arcade.pa.how", { n: PARRY_WINDOW })} best={best} total={PARRY_ROUND} onPlay={() => { setStarted(true); begin(null); setBefore(best); }}>
        {practice}
      </StartCard>
    );
  }
  if (over) {
    return (
      <EndCard
        style={style}
        results={hits}
        rank={t(score >= 8 ? "history.arcade.lc.rank.top" : score >= 5 ? "history.arcade.lc.rank.good" : "history.arcade.pa.rank.low")}
        best={best}
        before={before}
        onAgain={restart}
        onShare={share}
        actions={practice}
      >
        {results.map(({ pick: p, verdict: v }, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span>{name(p.attacker)} · {moveName(p)}</span>
            <span className={`tabular-nums font-semibold ${v.result === "parry" ? "text-success" : "text-danger"}`}>{t(`history.arcade.pa.r.${v.result}`)}</span>
          </li>
        ))}
      </EndCard>
    );
  }

  const last = phase === "done" ? results.at(-1) : undefined;
  const label = phase === "loading" ? t("history.arcade.react.loading") : pick ? t("history.arcade.pa.label", { who: name(pick.attacker), move: moveName(pick), hit: PARRY_CAST[pick.attacker].moves[pick.move]!.hit }) : "";
  return (
    <GameStage style={style} ratio={W / H} bar={
      <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-meta font-semibold text-muted">{t("history.arcade.fq.progress", { n: Math.min(Math.max(1, asked), PARRY_ROUND), total: PARRY_ROUND })}</p>
          <div className="flex items-center gap-2">
            {speed(phase === "holding" || phase === "attack")}
            <Pips results={hits} total={PARRY_ROUND} />
          </div>
        </div>
    }>
      <button
        type="button"
        onPointerDown={(e) => down(e.timeStamp)}
        onMouseDown={(e) => e.preventDefault()} // the focus stays on Next
        onKeyDown={(e) => (e.key === " " || e.key === "Enter") && e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
        aria-disabled={phase === "done" || phase === "loading"}
        aria-label={t("history.arcade.pa.press")}
        data-phase={phase}
        className="arcade-stage-screen relative block w-full touch-none select-none overflow-hidden rounded border border-white/15 bg-(--inset) aria-disabled:cursor-default"
      >
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />
        <span className="pointer-events-none absolute left-3 top-2 text-sm font-bold text-white/80">{label}</span>
        {phase === "ready" && <span className="pointer-events-none absolute inset-x-0 top-10 text-center text-sm font-bold text-white">{t("history.arcade.pa.hold")}</span>}
      </button>
      {phase !== "done" && <p className="text-meta text-muted">{t("history.arcade.pa.hint")}</p>}
      {last && (
        <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
          <p id={SAID} className="text-sm font-semibold">{verdictText(last.pick, last.verdict)}</p>
          <GoButton onGo={() => (results.length >= PARRY_ROUND ? setOver(true) : begin(last.pick))} stage describedBy={SAID} className="btn btn-md btn-inverse">
            {t(results.length >= PARRY_ROUND ? "history.arcade.sets.results" : "history.arcade.hl.next")}
          </GoButton>
        </Reveal>
      )}
      {half && <p className="text-meta text-muted">{t("history.arcade.tech.half")}</p>}
      {/* Under the result (as the replay quizzes since round 1347): above it, it pushed Next off a laptop's screen. */}
      <DetailSwitch painted />
      {padOn && <p className="text-meta text-muted">{t("history.arcade.pa.pad")} {t("history.arcade.pad.start")}</p>}
      <p className="text-meta text-muted">{t("history.arcade.pa.note", { n: PARRY_WINDOW })}</p>
    </GameStage>
  );
}
