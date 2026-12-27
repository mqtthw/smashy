"use client";
// Wobble (round 1663; the rules and what is and isn't the game's are in lib/wobble.ts): one button, 200 presses a minute.
// Four clicks count in, then each press is both climbers' button, as in the game: whoever is free moves, so Popo and Nana hit in turn
// (wobbleScene.ts, round 1664: from the game's files). The hold is played frame by frame by the game's own rules, checked against
// recordings of the running game (round 1666). The click stops after a while, then the notes do, and the player keeps the rhythm alone. A gap too long, or a press too soon to do anything, and the
// opponent is out. The presses' own times are what's judged, so a screen's or speaker's delay doesn't matter.
import { useCallback, useEffect, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { Confetti } from "@/components/arcade/ArcadeBits";
import GameStage from "@/components/arcade/GameStage";
import { GoButton, NewBest, SAID, useBackFromAway } from "@/components/arcade/TrainerCards";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { NANA_COLOR, POPO_COLOR, WOBBLE_FIGURES, drawWobble } from "@/components/arcade/wobbleScene";
import { usePad } from "@/components/arcade/usePad";
import Icon from "@/components/ui/Icon";
import { showToast } from "@/components/ui/Toaster";
import { padEdges } from "@/lib/gamepad";
import { useT } from "@/lib/i18n/client";
import { figuresReady } from "@/lib/outlines";
import { sharpen } from "@/lib/sharpCanvas";
import { figures, loadFigures } from "@/lib/timingArt";
import { useStoredState } from "@/lib/useStoredState";
import { BEAT_FRAMES, BEAT_MS, CLICK_UNTIL, FRAME, GOAL_PERCENT, HOLDS, NOTES_UNTIL, playHold, pressBy, rhythm, shownPercent, whyOver, type Hold } from "@/lib/wobble";

const W = 640;
const H = 300;
const FLOOR = 236;
const LANE = 30; // the notes' line
const RING = 150; // where a note is on the beat
const STEP = 96; // pixels a beat
const COUNT_IN = 4;
/** Where Fox is held, and pixels a game unit. */
const FOX_X = 312;
const S = 10.5;
/** From the end of the hold to the result (ms). */
const AFTER = 1300;

/** `presses` and `over` are times (ms); `hold` is the hold on the frame last shown; `heard`, how many hits have sounded. */
type Live = { start: number; presses: number[]; hold: Hold; over: number | null; why: ReturnType<typeof whyOver> | null; clicked: number; heard: number };
/** The presses as the game's frames, from the first. */
const framesOf = (s: Live) => s.presses.map((p) => Math.round((p - s.presses[0]) / FRAME));
const frameAt = (s: Live, now: number) => (s.presses.length ? Math.max(0, Math.floor((now - s.presses[0]) / FRAME)) : Math.floor((now - (Number.isFinite(s.start) ? s.start : 0)) / FRAME) - 1e8);

/** The click and the hits' two drums, made here from plain tones. Silent where the browser has no sound or won't start it. */
class Drums {
  private ctx: AudioContext | null = null;
  start() {
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
  }
  stop() {
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
  private tone(from: number, to: number, length: number, loud: number, wait = 0, type: OscillatorType = "sine") {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    const at = c.currentTime + Math.max(0, wait);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(loud, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(gain).connect(c.destination);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }
  /** `wait`: seconds from now; the speaker's own delay is taken off where the browser says it. */
  click(wait: number, high: boolean) {
    this.tone(high ? 1500 : 1050, high ? 1400 : 1000, 0.04, 0.16, wait - (this.ctx?.outputLatency || 0), "triangle");
  }
  hit(by: "pummel" | "tilt") {
    if (by === "pummel") this.tone(150, 52, 0.12, 0.4);
    else this.tone(330, 130, 0.1, 0.32, 0, "triangle");
  }
  out() {
    this.tone(420, 90, 0.35, 0.22, 0, "sawtooth");
  }
}

function draw(ctx: CanvasRenderingContext2D, s: Live, now: number, color: string) {
  sharpen(ctx, W, H);
  ctx.clearRect(0, 0, W, H);
  const { presses } = s;
  const since = presses.length ? now - presses.at(-1)! : Infinity;
  const f = frameAt(s, now);
  drawWobble(ctx, W, H, FLOOR, { f, hold: s.hold }, { x: FOX_X, s: S });
  // The hold: a ring that closes as the time for the next press runs out.
  const limit = presses.length && s.over === null ? pressBy(framesOf(s), f) : null;
  if (limit !== null) {
    const left = Math.max(0, Math.min(1, (limit - f) / HOLDS[1]));
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(8,5,32,0.6)";
    ctx.beginPath();
    ctx.arc(60, 104, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = left > 0.35 ? color : "#ff5a4f";
    ctx.beginPath();
    ctx.arc(60, 104, 26, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
    ctx.stroke();
  }
  // The notes, sliding to the ring: Popo's blue and Nana's pink. After a while they fade, and the ring stays.
  ctx.fillStyle = "rgba(8,5,32,0.55)";
  ctx.fillRect(0, LANE - 21, W, 42);
  const beat = (now - s.start) / BEAT_MS;
  const first = presses.length ? Math.round((presses[0] - s.start) / BEAT_MS) : COUNT_IN;
  const fade = presses.length <= NOTES_UNTIL ? 1 : Math.max(0, 1 - (presses.length - NOTES_UNTIL) / 4);
  for (let i = Math.floor(beat) - 1; i < beat + 6; i++) {
    const x = RING + (i - beat) * STEP;
    if (i < 0 || x < RING - 60) continue;
    const count = i < COUNT_IN;
    const passed = x < RING ? Math.max(0, 1 - (RING - x) / 50) : 1;
    ctx.globalAlpha = (count ? 0.75 : fade) * passed;
    ctx.beginPath();
    ctx.arc(x, LANE, count ? 7 : 12, 0, Math.PI * 2);
    ctx.fillStyle = count ? "#ffffff" : (i - first) % 2 === 0 ? POPO_COLOR : NANA_COLOR;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const pop = since < 130 ? 1 - since / 130 : 0;
  ctx.lineWidth = 3 + pop * 3;
  ctx.strokeStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(RING, LANE, 16 + pop * 4, 0, Math.PI * 2);
  ctx.stroke();
  // The gap between the last two presses, on a line from too fast to too slow.
  const x0 = 170;
  const x1 = 470;
  const [low, high] = [12, 27];
  const xOf = (frames: number) => x0 + ((Math.max(low, Math.min(high, frames)) - low) / (high - low)) * (x1 - x0);
  const y = H - 24;
  ctx.fillStyle = "rgba(8,5,32,0.6)";
  ctx.fillRect(0, H - 42, W, 42);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(x0, y, x1 - x0, 9);
  ctx.fillStyle = color;
  ctx.fillRect(xOf(HOLDS[0] - 0.5), y, xOf(HOLDS[1] + 0.5) - xOf(HOLDS[0] - 0.5), 9);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(xOf(BEAT_FRAMES) - 1.5, y - 5, 3, 19);
  for (let i = Math.max(1, presses.length - 5); i < presses.length; i++) {
    const x = xOf((presses[i] - presses[i - 1]) / FRAME);
    ctx.globalAlpha = 1 - (presses.length - 1 - i) * 0.2;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 13);
    ctx.lineTo(x + 7, y - 13);
    ctx.lineTo(x, y - 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export default function Wobble() {
  const t = useT();
  const look = GAME_LOOK.wobble;
  const [screen, setScreen] = useState<"start" | "play" | "over">("start");
  const [run, setRun] = useState(0);
  const [percent, setPercent] = useState(0);
  const [result, setResult] = useState<{ percent: number; why: ReturnType<typeof whyOver>; beat: ReturnType<typeof rhythm> } | null>(null);
  const [before, setBefore] = useState(0);
  const [bestStored, setBest] = useStoredState("arcade.wobble.best", "0");
  const best = Number(bestStored) || 0;
  const [soundStored, setSound] = useStoredState("arcade.wobble.sound", "1");
  const sound = soundStored !== "0";
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live | null>(null);
  const drums = useRef<Drums | null>(null);
  const kept = useRef({ sound, best });
  useEffect(() => {
    kept.current = { sound, best };
  });
  useEffect(() => () => {
    drums.current?.stop();
    drums.current = null;
  }, []);

  const press = useCallback((at: number) => {
    const s = live.current;
    if (!s || s.over !== null || at < s.start + (COUNT_IN - 0.5) * BEAT_MS) return;
    s.presses.push(at);
  }, []);

  // `run` counts the tries: each one is a new hold. A page kept hidden and shown again starts its try over.
  useEffect(() => {
    if (screen !== "play") return;
    loadFigures(WOBBLE_FIGURES);
    const asked = performance.now();
    let ready = false;
    const s: Live = { start: Infinity, presses: [], hold: playHold([], -1), over: null, why: null, clicked: -1, heard: 0 };
    live.current = s;
    let raf = 0;
    const tick = (now: number) => {
      // The count starts once the three fighters are here (a file that never comes leaves them out).
      if (!ready && WOBBLE_FIGURES.every((w) => figures[w] !== undefined) && figuresReady(WOBBLE_FIGURES.map((w) => figures[w]), now - asked)) {
        ready = true;
        s.start = now + 500;
        if (canvas.current) canvas.current.dataset.start = String(s.start); // read by the clip recorder (tools/social-clips/tour.mjs)
      }
      // The clicks, each asked for a little ahead so it comes on time.
      const next = s.clicked + 1;
      const at = s.start + next * BEAT_MS;
      if (at - now < 120) {
        s.clicked = next;
        if (s.over === null && s.presses.length < CLICK_UNTIL && kept.current.sound && at >= now - 30) drums.current?.click((at - now) / 1000, next < COUNT_IN);
      }
      if (s.presses.length) {
        s.hold = playHold(framesOf(s), frameAt(s, now));
        // A hit sounds as it lands, as in the game: a pummel 12 frames after its press, a tilt 11.
        for (const hit of s.hold.hits.slice(s.heard)) if (kept.current.sound) drums.current?.hit(hit.by);
        if (s.hold.hits.length !== s.heard) setPercent(shownPercent(s.hold));
        s.heard = s.hold.hits.length;
        if (s.over === null && (s.hold.out !== null || shownPercent(s.hold) >= GOAL_PERCENT)) {
          s.over = now;
          s.why = whyOver(s.hold);
          if (s.why !== "goal" && kept.current.sound) drums.current?.out();
        }
      }
      const ctx = canvas.current?.getContext("2d");
      if (ctx) draw(ctx, s, now, look.color);
      if (s.over !== null && now - s.over > AFTER) {
        const got = shownPercent(s.hold);
        setResult({ percent: got, why: s.why ?? "slow", beat: rhythm(s.presses) });
        if (got > kept.current.best) setBest(String(got));
        setScreen("over");
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [screen, run, look.color, setBest]);

  useEffect(() => {
    if (screen !== "play") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.key === "Tab" || e.key === "Escape" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest(".arcade-toggle, .arcade-stage-toggle")) return;
      e.preventDefault();
      press(e.timeStamp);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, press]);
  const padOn = usePad((is, was, at) => {
    if (screen === "play" && padEdges(is, was).any) press(at);
  });

  const play = () => {
    drums.current ??= new Drums();
    if (sound) drums.current.start();
    setBefore(best);
    setPercent(0);
    setRun((n) => n + 1);
    setScreen("play");
  };
  useBackFromAway(() => {
    if (screen !== "play" || live.current?.over != null) return;
    setPercent(0);
    setRun((n) => n + 1);
  });
  const share = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(`${t(look.title)} ${result.percent}%${result.beat ? ` · ${result.beat.bpm} BPM` : ""}\nhttps://smashy.gg/arcade/wobble`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };

  const style = { "--tile": look.color } as React.CSSProperties;
  const bestChip = best > 0 && <span className="arcade-start-best"><Icon name="star" filled /> {t("history.arcade.wob.best", { n: best })}</span>;
  const soundButton = (
    <button type="button" className="arcade-toggle" aria-pressed={sound} onClick={() => {
      setSound(sound ? "0" : "1");
      if (!sound) (drums.current ??= new Drums()).start();
    }}>
      <span aria-hidden="true" className="arcade-toggle-dot" />
      {t("history.arcade.wob.sound")}
    </button>
  );

  if (screen === "start") {
    return (
      <div className="arcade-start flex flex-col gap-3 p-4 sm:p-5" style={style}>
        <div className="flex flex-wrap items-center gap-3">
          <GoButton onGo={play} quiet className="arcade-promo-btn arcade-start-play">{t("history.arcade.play")} <Icon name="arrowRight" /></GoButton>
          {bestChip}
          {soundButton}
        </div>
        <p className="text-sm">{t("history.arcade.wob.how", { goal: GOAL_PERCENT })}</p>
        <p className="text-meta text-muted">{t("history.arcade.wob.note")}</p>
      </div>
    );
  }
  if (screen === "over" && result) {
    return (
      <div className="arcade-pop arcade-start relative flex flex-col gap-4 p-4 sm:p-5" style={style}>
        {result.why === "goal" && <Confetti />}
        <div id={SAID} role="status">
          <p className="text-5xl font-black italic tabular-nums leading-none"><span className="arcade-bump">{result.percent}</span><span className="text-2xl text-muted">%</span></p>
          <p className="mt-1 text-lg font-bold">{t(result.why === "goal" ? "history.arcade.wob.rank.goal" : result.percent >= 100 ? "history.arcade.lc.rank.good" : "history.arcade.wob.rank.low")}</p>
          <p className="text-sm">{t(`history.arcade.wob.over.${result.why}`, { goal: GOAL_PERCENT })}{result.beat ? ` ${t("history.arcade.wob.beat", { bpm: result.beat.bpm, ms: result.beat.off })}` : ""}</p>
          {before > 0 && best > before && <NewBest />}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <GoButton onGo={play} guard={700} describedBy={SAID} className="arcade-promo-btn arcade-start-play">{t("history.arcade.hl.again")} <Icon name="arrowRight" /></GoButton>
          {bestChip}
          <button type="button" onClick={share} className="btn btn-md btn-outline">{t("history.arcade.share")}</button>
          {soundButton}
        </div>
      </div>
    );
  }
  return (
    <GameStage style={style} ratio={W / H} bar={
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta font-semibold text-muted">{t("history.arcade.wob.goal", { goal: GOAL_PERCENT })}</p>
        {soundButton}
      </div>
    }>
      <button
        type="button"
        onPointerDown={(e) => press(e.timeStamp)}
        onContextMenu={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
        onKeyDown={(e) => (e.key === " " || e.key === "Enter") && e.preventDefault()}
        aria-label={t("history.arcade.wob.press")}
        className="arcade-stage-screen relative block w-full touch-none select-none overflow-hidden rounded border border-white/15 bg-(--inset)"
      >
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />
        <span aria-hidden="true" className="pointer-events-none absolute right-4 top-[22%] text-3xl font-black italic tabular-nums text-white sm:text-5xl">{percent}%</span>
        <span aria-hidden="true" className="pointer-events-none absolute bottom-[3%] left-3 text-meta font-bold text-white/80">{t("history.arcade.wob.fast")}</span>
        <span aria-hidden="true" className="pointer-events-none absolute bottom-[3%] right-3 text-meta font-bold text-white/80">{t("history.arcade.wob.slow")}</span>
      </button>
      <p className="text-sm font-semibold">{t("history.arcade.wob.hint")}</p>
      <DetailSwitch painted />
      {padOn && <p className="text-meta text-muted">{t("history.arcade.pad.react")} {t("history.arcade.pad.start")}</p>}
    </GameStage>
  );
}
