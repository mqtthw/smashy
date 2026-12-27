"use client";
// The power shield trainer (round 1663; the rules and what is and isn't the game's are in lib/powershield.ts). Falco or
// Fox fires, or a slow strong attack comes, at Marth (powershieldScene.ts, round 1664: all from the game's own files);
// press so the shield comes up just before it arrives. The first time, the player matches their screen (TapDelay.tsx),
// and that delay is taken off every press: without it the two frames that count were lost in the screen and the
// keyboard, and Matthew had the first version removed.
// Round 1666: each try is played by the game's own frame-by-frame rules, checked against recordings of the running game, with a
// console's and tube TV's delay in place of the player's: hold to keep the shield up, let go and it drops, 8 frames at least.
// After each try a strip shows the frames around the hit, the ones that count, and where the press came.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { Pips, Reveal } from "@/components/arcade/ArcadeBits";
import GameStage from "@/components/arcade/GameStage";
import TapDelay from "@/components/arcade/TapDelay";
import { EndCard, GoButton, SAID, StartCard, useBackFromAway } from "@/components/arcade/TrainerCards";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { PS_FIGURES, drawPowershield, tryFigures } from "@/components/arcade/powershieldScene";
import { usePad } from "@/components/arcade/usePad";
import Icon from "@/components/ui/Icon";
import { showToast } from "@/components/ui/Toaster";
import { characterName } from "@/lib/characters";
import { padEdges } from "@/lib/gamepad";
import { useT } from "@/lib/i18n/client";
import { figuresReady } from "@/lib/outlines";
import { CONSOLE_DELAY, FRAME_MS, HEIGHTS, PS_ROUND, PS_WINDOW, judgeTry, nextTry, playTry, pressWindow, pressedAt, type PsHold, type PsMode, type PsTry, type PsVerdict } from "@/lib/powershield";
import { sharpen } from "@/lib/sharpCanvas";
import { readDelay } from "@/lib/tapDelay";
import { figures, loadFigures, loadTimingEffects } from "@/lib/timingArt";
import { useStoredState } from "@/lib/useStoredState";

const W = 640;
const H = 276;
const FLOOR = 212;
/** How long a try waits after the hit for a late press before it's a miss (ms). */
const LATE_MS = 260;

type Phase = "wait" | "play" | "done";
type Live = {
  phase: Phase;
  asked: number;
  /** When frame 0, the attacker's first, begins on the try's clock (real time at the chosen speed). */
  zero: number | null;
  holds: { down: number; up: number | null; by: string }[];
  verdict: PsVerdict | null;
  /** The frame of the press that decided it. */
  press: number | null;
};
const fresh = (): Live => ({ phase: "wait", asked: 0, zero: null, holds: [], verdict: null, press: null });

/** The frame a press or a let-go at `at` (real time) comes on: the player's own delay taken off, the console's put on. */
const frameOf = (at: number, zero: number, { delay, rate }: { delay: number; rate: number }) => Math.round((pressedAt(at, delay) * rate - zero) / FRAME_MS);
/** The last time a press that counts can still be on its way, from frame 0 on the try's clock: a screen slower than the console's. */
const knownAt = (tr: PsTry, delay: number, rate: number) => (pressWindow(tr)[1] + 0.5) * FRAME_MS + Math.max(0, delay - CONSOLE_DELAY) * rate;
/** The frame shown at `since` from frame 0. A hit waits for a press that's still on its way, and plays on from there. */
function shown(tr: PsTry, holds: readonly PsHold[], since: number, known: number) {
  const f = since / FRAME_MS;
  const { meet } = playTry(tr, holds, Math.floor(f));
  if (meet?.kind !== "hit") return f;
  return since < known ? Math.min(f, meet.at - 1) : f - Math.max(0, known / FRAME_MS - meet.at);
}

function draw(ctx: CanvasRenderingContext2D, tr: PsTry, s: Live, now: number, color: string, delay: number, rate: number) {
  sharpen(ctx, W, H);
  ctx.clearRect(0, 0, W, H);
  const f = s.zero === null ? (now - s.asked) / FRAME_MS - 1e5 : shown(tr, s.holds, now - s.zero, knownAt(tr, delay, rate));
  const lit = drawPowershield(ctx, W, H, FLOOR, tr, { f, holds: s.holds });
  // Where the laser is as a press counts: the frames that do, earlier by the time a press takes to get in.
  if (lit && !s.verdict) {
    const x = lit.x - ((CONSOLE_DELAY * rate) / FRAME_MS) * lit.step;
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(x, lit.y - 24, lit.w, 48);
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillRect(x, lit.y - 24, 2, 48);
  }
  if (!s.verdict) return;
  const good = s.verdict.kind === "in";
  ctx.fillStyle = "rgba(8,5,32,0.6)";
  ctx.fillRect(0, H - 48, W, 48);
  // The strip: twelve frames before the hit and three after; the ones a press counts on lit; the press marked. One cell, one frame of the game.
  const [first, last] = pressWindow(tr);
  const cells = 16;
  const cw = 26;
  const x0 = (W - cells * cw) / 2;
  const y0 = H - 26;
  const hitCell = 12; // the cell whose right edge is the hit
  for (let i = 0; i < cells; i++) {
    ctx.fillStyle = i > hitCell - 1 - (last - first + 1) && i < hitCell ? color : "rgba(255,255,255,0.16)";
    ctx.fillRect(x0 + i * cw + 1, y0, cw - 2, 13);
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x0 + hitCell * cw - 1.5, y0 - 6, 3, 25);
  if (s.press !== null) {
    const at = Math.max(-0.4, Math.min(cells + 0.4, hitCell - 0.5 - (last - s.press)));
    const cx = x0 + at * cw;
    ctx.fillStyle = good ? "#ffffff" : "#ff5a4f";
    ctx.beginPath();
    ctx.moveTo(cx - 7, y0 - 14);
    ctx.lineTo(cx + 7, y0 - 14);
    ctx.lineTo(cx, y0 - 2);
    ctx.closePath();
    ctx.fill();
  }
}

export default function Powershield() {
  const t = useT();
  const look = GAME_LOOK.powershield;
  const [screen, setScreen] = useState<"start" | "match" | "play" | "over">("start");
  const [modeStored, setModeStored] = useStoredState("arcade.ps.mode", "laser");
  const mode: PsMode = modeStored === "swing" || modeStored === "fox" ? modeStored : "laser";
  // Which of Falco's lasers: every height, or only one to work on.
  const [heightStored, setHeightStored] = useStoredState("arcade.ps.height", "");
  const height = HEIGHTS.find((h) => h === heightStored) ?? null;
  const [delayStored, setDelay] = useStoredState("arcade.delay", "");
  const delay = readDelay(delayStored);
  const [halfStored, setHalfStored] = useStoredState("arcade.ps.half", "");
  const half = halfStored === "1";
  const [bestLaser, setBestLaser] = useStoredState("arcade.ps.laser.best", "0");
  const [bestFox, setBestFox] = useStoredState("arcade.ps.fox.best", "0");
  const [bestSwing, setBestSwing] = useStoredState("arcade.ps.swing.best", "0");
  const bestOf = (m: PsMode) => Number(m === "laser" ? bestLaser : m === "fox" ? bestFox : bestSwing) || 0;
  const best = bestOf(mode);
  const [now, setNow] = useState<PsTry | null>(null);
  const [phase, setPhase] = useState<Phase>("wait");
  const [results, setResults] = useState<{ tr: PsTry; verdict: PsVerdict }[]>([]);
  const [before, setBefore] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live>(fresh());
  // The try already judged: Next keeps a page you leave and runs its effects again when you come back (as in LCancel).
  const judged = useRef<PsTry | null>(null);
  const slowRun = useRef(false);
  // What the running try reads without starting again when it changes.
  const kept = useRef({ delay: 0, rate: 1, best, height, save: (n: string) => setBestLaser(n) });
  useEffect(() => {
    kept.current = { delay: delay ?? 0, rate: half ? 0.5 : 1, best, height, save: mode === "laser" ? setBestLaser : mode === "fox" ? setBestFox : setBestSwing };
  });
  const hits = useMemo(() => results.map((r) => r.verdict.kind === "in"), [results]);
  const score = hits.filter(Boolean).length;

  const deal = useCallback((m: PsMode) => {
    setNow(nextTry(m, Math.random, kept.current.height));
    setPhase("wait");
  }, []);

  const decide = useCallback((tr: PsTry, got: { verdict: PsVerdict; press: number | null }) => {
    const s = live.current;
    if (s.verdict) return;
    Object.assign(s, got);
    s.phase = "done";
    judged.current = tr;
    if (kept.current.rate !== 1) slowRun.current = true;
    setPhase("done");
    setResults((list) => [...list, { tr, verdict: got.verdict }]);
  }, []);

  // A full round at full speed can be a new best.
  useEffect(() => {
    if (results.length < PS_ROUND || slowRun.current) return;
    if (score > kept.current.best) kept.current.save(String(score));
  }, [results.length, score]);

  const press = useCallback((at: number, by: string) => {
    const s = live.current;
    if (s.phase !== "play" || s.zero === null) return;
    s.holds.push({ down: frameOf(at, s.zero, kept.current), up: null, by });
  }, []);
  /** Letting go drops the shield, also once the try's judged. */
  const release = useCallback((at: number, by: string) => {
    const { zero, holds } = live.current;
    if (zero === null) return;
    const up = frameOf(at, zero, kept.current);
    live.current.holds = holds.map((h) => (h.up === null && h.by === by ? { ...h, up: Math.max(h.down + 1, up) } : h));
  }, []);

  useEffect(() => {
    if (!now) return;
    if (judged.current === now) return;
    live.current = fresh();
    let raf = 0;
    const tick = (real: number) => {
      const s = live.current;
      const { rate, delay: late } = kept.current;
      // The try's clock: real time at the chosen speed.
      const at = real * rate;
      if (!s.asked) s.asked = at;
      // The try starts once its two fighters are here (a file that never comes leaves them out).
      const here = tryFigures(now);
      if (s.zero === null && here.every((w) => figures[w] !== undefined) && figuresReady(here.map((w) => figures[w]), (at - s.asked) / rate)) {
        s.zero = at + now.wait * rate;
        if (canvas.current) canvas.current.dataset.hit = String((s.zero + now.lead * FRAME_MS) / rate - CONSOLE_DELAY + late); // when to press; read by the clip recorder (tools/social-clips/tour.mjs)
        s.phase = "play"; // a press before the shot counts too: it's just far too early
        setPhase("play");
      }
      if (s.phase === "play" && s.zero !== null) {
        const since = at - s.zero;
        const { meet } = playTry(now, s.holds, Math.floor(since / FRAME_MS));
        const known = knownAt(now, late, rate);
        if (meet && (meet.kind !== "hit" || (since >= known && (s.holds.length > 0 || since >= known + LATE_MS * rate)))) decide(now, judgeTry(now, s.holds, meet));
      }
      const ctx = canvas.current?.getContext("2d");
      if (ctx) draw(ctx, now, s, at, look.color, late, rate);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [now, decide, look.color]);

  useEffect(() => {
    if (screen !== "play" || phase === "done") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.key === "Tab" || e.key === "Escape" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest(".arcade-toggle, .arcade-stage-toggle")) return;
      e.preventDefault();
      press(e.timeStamp, e.code);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, phase, press]);
  useEffect(() => {
    if (screen !== "play") return;
    const up = (e: KeyboardEvent) => release(e.timeStamp, e.code);
    const lift = (e: PointerEvent) => release(e.timeStamp, "pointer");
    window.addEventListener("keyup", up);
    window.addEventListener("pointerup", lift);
    window.addEventListener("pointercancel", lift);
    return () => {
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerup", lift);
      window.removeEventListener("pointercancel", lift);
    };
  }, [screen, release]);
  const padOn = usePad((is, was, at) => {
    if (screen !== "play") return;
    if (was.any && !is.any) release(at, "pad");
    else if (padEdges(is, was).any) press(at, "pad");
  });
  useBackFromAway(() => {
    if (screen === "play" && live.current.phase === "play") deal(mode);
  });

  // The game's files, once a round is on its way (all this mode's, so no try waits for its own).
  useEffect(() => {
    if (screen === "start") return;
    loadFigures(PS_FIGURES[mode]);
    loadTimingEffects();
  }, [screen, mode]);

  const play = (m: PsMode) => {
    slowRun.current = false;
    setBefore(bestOf(m));
    setResults([]);
    setScreen("play");
    deal(m);
  };
  const matched = useCallback((d: number) => {
    setDelay(String(d));
    slowRun.current = false;
    setBefore(kept.current.best);
    setResults([]);
    setScreen("play");
    deal(mode);
  }, [setDelay, deal, mode]);
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${t(look.title)} ${score}/${results.length}\n${hits.map((a) => (a ? "🟩" : "🟥")).join("")}\nhttps://smashy.gg/arcade/powershield`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };

  const named = (tr: PsTry) => tr.mode !== "swing" ? t(`history.arcade.ps.speed.${tr.who}`) : tr.who === "captain-falcon" ? t("history.arcade.ps.punch") : `${characterName("melee", tr.who)}: ${t("history.arcade.mv.fsmash")}`;
  const said = (tr: PsTry, v: PsVerdict) =>
    v.kind === "in" ? t(tr.mode === "swing" ? "history.arcade.ps.inSwing" : "history.arcade.ps.inLaser", { n: v.frame, w: PS_WINDOW[tr.mode] })
      : v.kind === "early" ? t("history.arcade.ps.early", { n: v.by })
        : v.kind === "over" ? t("history.arcade.ps.over")
        : v.kind === "dropped" ? t("history.arcade.ps.dropped", { n: v.by })
        : v.kind === "late" ? t("history.arcade.ps.late", { n: v.by })
          : t("history.arcade.ps.missed");
  const style = { "--tile": look.color } as React.CSSProperties;
  const picks = (
    <>
      <div role="group" aria-label={t("history.arcade.ps.mode")} className="flex flex-wrap gap-2">
        {(["laser", "fox", "swing"] as const).map((m) => (
          <button key={m} type="button" className="arcade-pick" aria-pressed={mode === m} onClick={() => setModeStored(m)}>{t(`history.arcade.ps.${m}`)}</button>
        ))}
      </div>
      {mode === "laser" && (
        <div role="group" aria-label={t("history.arcade.ps.height")} className="flex flex-wrap gap-2">
          {([null, ...HEIGHTS] as const).map((h) => (
            <button key={h ?? "all"} type="button" className="arcade-pick" aria-pressed={height === h} onClick={() => setHeightStored(h ?? "")}>{t(h ? `history.arcade.ps.height.${h}` : "history.arcade.ps.height.all")}</button>
          ))}
        </div>
      )}
      <button type="button" className="arcade-toggle" aria-pressed={half} onClick={() => setHalfStored(half ? "" : "1")} title={t("history.arcade.tech.half")}>
        <span aria-hidden="true" className="arcade-toggle-dot" />
        {t("history.arcade.tech.halfShort")}
      </button>
    </>
  );
  const again = delay !== null && (
    <p className="text-meta text-muted">
      {t("history.arcade.td.now", { n: delay })}{" "}
      <button type="button" className="underline underline-offset-2" onClick={() => setScreen("match")}>{t("history.arcade.td.again")}</button>
    </p>
  );

  if (screen === "start") {
    return (
      <div className="flex flex-col gap-2">
        <StartCard style={style} how={t("history.arcade.ps.how")} best={best} total={PS_ROUND} onPlay={() => (delay === null ? setScreen("match") : play(mode))}>
          {picks}
        </StartCard>
        {again}
      </div>
    );
  }
  if (screen === "match") {
    return (
      <GameStage key="match" style={style} ratio={W / H} bar={<p className="text-meta font-semibold text-muted">{t("history.arcade.td.title")}</p>}>
        <TapDelay color={look.color} onDone={matched} />
      </GameStage>
    );
  }
  if (screen === "over") {
    return (
      <div className="flex flex-col gap-2">
        <EndCard
          style={style}
          results={hits}
          rank={t(score >= 8 ? "history.arcade.lc.rank.top" : score >= 4 ? "history.arcade.lc.rank.good" : "history.arcade.ps.rank.low")}
          best={best}
          before={before}
          onAgain={() => play(mode)}
          onShare={share}
          actions={picks}
        >
          {results.map(({ tr, verdict: v }, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span>{tr.mode === "laser" ? t(`history.arcade.ps.height.${tr.hop.height}`) : named(tr)}</span>
              <span className={`tabular-nums font-semibold ${v.kind === "in" ? "text-success" : "text-danger"}`}>
                {v.kind === "in" ? <Icon name="check" /> : v.kind === "missed" ? <Icon name="close" /> : <>{v.kind === "late" ? "+" : "−"}{v.by} <Icon name="close" /></>}
              </span>
            </li>
          ))}
        </EndCard>
        {again}
      </div>
    );
  }

  const last = phase === "done" ? results.at(-1) : undefined;
  const n = Math.min(results.length + (phase === "done" ? 0 : 1), PS_ROUND);
  return (
    <GameStage style={style} ratio={W / H} bar={
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta font-semibold text-muted">{t("history.arcade.fq.progress", { n, total: PS_ROUND })}</p>
        <Pips results={hits} total={PS_ROUND} />
      </div>
    }>
      <button
        type="button"
        onPointerDown={(e) => press(e.timeStamp, "pointer")}
        onContextMenu={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()} // the focus stays on Next
        onKeyDown={(e) => (e.key === " " || e.key === "Enter") && e.preventDefault()}
        aria-disabled={phase === "done"}
        aria-label={t("history.arcade.ps.press")}
        data-phase={phase}
        className={`arcade-stage-screen relative block w-full select-none overflow-hidden rounded border border-white/15 bg-(--inset) aria-disabled:cursor-default ${phase === "done" ? "touch-manipulation" : "touch-none"}`}
      >
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />
        <span className="pointer-events-none absolute left-3 top-2 text-sm font-bold text-white/90">
          {now ? named(now) : ""}
        </span>
        {phase !== "done" && results.length === 0 && <span className="pointer-events-none absolute inset-x-3 bottom-2 text-center text-sm font-bold text-white/90">{t(mode === "swing" ? "history.arcade.ps.hint" : "history.arcade.ps.hintLaser")}</span>}
      </button>
      {/* Its space is always there, so the picture doesn't move as you press. */}
      <div className="min-h-22 sm:min-h-11">
        {last && (
          <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
            <p id={SAID} className="text-sm font-semibold">{said(last.tr, last.verdict)}</p>
            <GoButton onGo={() => (results.length >= PS_ROUND ? setScreen("over") : deal(mode))} stage describedBy={SAID} className="btn btn-md btn-inverse">
              {t(results.length >= PS_ROUND ? "history.arcade.sets.results" : "history.arcade.hl.next")}
            </GoButton>
          </Reveal>
        )}
      </div>
      <DetailSwitch painted />
      {half && <p className="text-meta text-muted">{t("history.arcade.tech.half")}</p>}
      {padOn && <p className="text-meta text-muted">{t("history.arcade.pad.react")} {t("history.arcade.pad.start")}</p>}
      <p className="text-meta text-muted">{t("history.arcade.ps.note")}</p>
    </GameStage>
  );
}
