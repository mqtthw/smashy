"use client";
// The power shield trainer (round 1663; the rules and what is and isn't the game's are in lib/powershield.ts). Falco or
// Fox fires, or a slow strong attack comes, at Marth (powershieldScene.ts, round 1664: all from the game's own files);
// press so the shield comes up just before it arrives. The first time, the player matches their screen (TapDelay.tsx),
// and that delay is taken off every press: without it the two frames that count were lost in the screen and the
// keyboard, and Matthew had the first version removed.
// After each try a strip shows the frames around the hit, the ones that count, and where the press came.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { Pips, Reveal } from "@/components/arcade/ArcadeBits";
import GameStage from "@/components/arcade/GameStage";
import TapDelay from "@/components/arcade/TapDelay";
import { EndCard, GoButton, SAID, StartCard, useBackFromAway } from "@/components/arcade/TrainerCards";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { PS_FIGURES, drawPowershield, tryFigures, type PsScene } from "@/components/arcade/powershieldScene";
import { usePad } from "@/components/arcade/usePad";
import Icon from "@/components/ui/Icon";
import { showToast } from "@/components/ui/Toaster";
import { characterName } from "@/lib/characters";
import { padEdges } from "@/lib/gamepad";
import { useT } from "@/lib/i18n/client";
import { figuresReady } from "@/lib/outlines";
import { FRAME_MS, PS_ROUND, PS_WINDOW, judgeShield, nextTry, type PsMode, type PsTry, type PsVerdict } from "@/lib/powershield";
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
type Live = { phase: Phase; from: number; hitAt: number | null; pressAt: number | null; rawPress: number | null; verdict: PsVerdict | null; decidedAt: number; outcome: PsScene["outcome"]; hitFrom: number; asked: number };
const fresh = (): Live => ({ phase: "wait", from: 0, hitAt: null, pressAt: null, rawPress: null, verdict: null, decidedAt: 0, outcome: null, hitFrom: 0, asked: 0 });

function draw(ctx: CanvasRenderingContext2D, tr: PsTry, s: Live, now: number, color: string) {
  sharpen(ctx, W, H);
  ctx.clearRect(0, 0, W, H);
  const hitAt = s.hitAt ?? Infinity;
  const f = s.hitAt === null ? -1 - Math.max(0, now - s.asked) / FRAME_MS : tr.lead - (hitAt - now) / FRAME_MS;
  const press = s.rawPress === null || s.hitAt === null ? null : tr.lead - (hitAt - s.rawPress) / FRAME_MS;
  const lit = drawPowershield(ctx, W, H, FLOOR, tr, { f, press, outcome: s.outcome, hitFrom: s.hitFrom });
  // Where the laser is while a press counts: as far as it flies in those frames.
  if (lit && !s.outcome) {
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(lit.edge - lit.zone, lit.y - 24, lit.zone, 48);
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillRect(lit.edge - lit.zone, lit.y - 24, 2, 48);
  }
  if (!s.verdict) return;
  const good = s.verdict.kind === "in";
  ctx.fillStyle = "rgba(8,5,32,0.6)";
  ctx.fillRect(0, H - 48, W, 48);
  // The strip: twelve frames before the hit and three after; the ones a press counts on lit; the press marked.
  const cells = 16;
  const cw = 26;
  const x0 = (W - cells * cw) / 2;
  const y0 = H - 26;
  const hitCell = 12; // the cell whose right edge is the hit
  for (let i = 0; i < cells; i++) {
    ctx.fillStyle = i >= hitCell - PS_WINDOW[tr.mode] && i < hitCell ? color : "rgba(255,255,255,0.16)";
    ctx.fillRect(x0 + i * cw + 1, y0, cw - 2, 13);
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x0 + hitCell * cw - 1.5, y0 - 6, 3, 25);
  if (s.pressAt !== null) {
    const at = Math.max(-0.4, Math.min(cells + 0.4, hitCell - (hitAt - s.pressAt) / FRAME_MS));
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
  const mode: PsMode = modeStored === "swing" ? "swing" : "laser";
  const [delayStored, setDelay] = useStoredState("arcade.delay", "");
  const delay = readDelay(delayStored);
  const [halfStored, setHalfStored] = useStoredState("arcade.ps.half", "");
  const half = halfStored === "1";
  const [bestLaser, setBestLaser] = useStoredState("arcade.ps.laser.best", "0");
  const [bestSwing, setBestSwing] = useStoredState("arcade.ps.swing.best", "0");
  const best = Number(mode === "laser" ? bestLaser : bestSwing) || 0;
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
  const kept = useRef({ delay: 0, rate: 1, best, save: (n: string) => setBestLaser(n) });
  useEffect(() => {
    kept.current = { delay: delay ?? 0, rate: half ? 0.5 : 1, best, save: mode === "laser" ? setBestLaser : setBestSwing };
  });
  const hits = useMemo(() => results.map((r) => r.verdict.kind === "in"), [results]);
  const score = hits.filter(Boolean).length;

  const deal = useCallback((m: PsMode) => {
    setNow(nextTry(m, Math.random));
    setPhase("wait");
  }, []);

  const decide = useCallback((tr: PsTry, at: number) => {
    const s = live.current;
    if (s.verdict || s.hitAt === null) return;
    const verdict = judgeShield(tr.mode, s.hitAt, s.pressAt);
    s.verdict = verdict;
    s.decidedAt = at;
    s.phase = "done";
    judged.current = tr;
    if (kept.current.rate !== 1) slowRun.current = true;
    setPhase("done");
    setResults((list) => [...list, { tr, verdict }]);
  }, []);

  // A full round at full speed can be a new best.
  useEffect(() => {
    if (results.length < PS_ROUND || slowRun.current) return;
    if (score > kept.current.best) kept.current.save(String(score));
  }, [results.length, score]);

  /** The press: only the first one of a try counts. The player's own delay is taken off it, in real time. */
  const press = useCallback((at: number) => {
    const s = live.current;
    if (s.phase !== "play" || s.rawPress !== null) return;
    s.rawPress = at * kept.current.rate;
    s.pressAt = (at - kept.current.delay) * kept.current.rate;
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
      if (!s.from && here.every((w) => figures[w] !== undefined) && figuresReady(here.map((w) => figures[w]), (at - s.asked) / rate)) s.from = at;
      if (s.from && s.phase === "wait" && s.hitAt === null) {
        s.hitAt = s.from + now.wait * rate + now.lead * FRAME_MS;
        if (canvas.current) canvas.current.dataset.hit = String(s.hitAt / rate); // read by the clip recorder (tools/social-clips/tour.mjs)
        s.phase = "play"; // a press before the shot counts too: it's just far too early
        setPhase("play");
      }
      if (s.phase === "play" && s.hitAt !== null) {
        // A press for this hit can still be on its way for as long as the player's own delay.
        const known = s.hitAt + Math.max(0, late) * rate + 4;
        if (at >= s.hitAt && !s.outcome && (s.pressAt !== null || at >= known)) {
          const kind = judgeShield(now.mode, s.hitAt, s.pressAt).kind;
          s.outcome = kind === "in" ? "power" : kind === "early" ? "block" : "hit";
          s.hitFrom = now.lead + (at - s.hitAt) / FRAME_MS;
        }
        if (s.pressAt !== null ? at >= Math.max(s.hitAt, s.rawPress ?? 0) : at >= known + LATE_MS * rate) decide(now, at);
      }
      const ctx = canvas.current?.getContext("2d");
      if (ctx) draw(ctx, now, s, at, look.color);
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
      press(e.timeStamp);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, phase, press]);
  const padOn = usePad((is, was, at) => {
    if (screen === "play" && padEdges(is, was).any) press(at);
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
    setBefore(Number(m === "laser" ? bestLaser : bestSwing) || 0);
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

  const named = (tr: PsTry) => tr.mode === "laser" ? t(`history.arcade.ps.speed.${tr.who}`) : tr.who === "captain-falcon" ? t("history.arcade.ps.punch") : `${characterName("melee", tr.who)}: ${t("history.arcade.mv.fsmash")}`;
  const said = (tr: PsTry, v: PsVerdict) =>
    v.kind === "in" ? t(tr.mode === "laser" ? "history.arcade.ps.inLaser" : "history.arcade.ps.inSwing", { n: v.frame, w: PS_WINDOW[tr.mode] })
      : v.kind === "early" ? t("history.arcade.ps.early", { n: v.by })
        : v.kind === "late" ? t("history.arcade.ps.late", { n: v.by })
          : t("history.arcade.ps.missed");
  const style = { "--tile": look.color } as React.CSSProperties;
  const picks = (
    <>
      <div role="group" aria-label={t("history.arcade.ps.mode")} className="flex flex-wrap gap-2">
        {(["laser", "swing"] as const).map((m) => (
          <button key={m} type="button" className="arcade-pick" aria-pressed={mode === m} onClick={() => setModeStored(m)}>{t(`history.arcade.ps.${m}`)}</button>
        ))}
      </div>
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
              <span>{named(tr)}</span>
              <span className={`tabular-nums font-semibold ${v.kind === "in" ? "text-success" : "text-danger"}`}>
                {v.kind === "in" ? <Icon name="check" /> : v.kind === "missed" ? <Icon name="close" /> : <>{v.kind === "early" ? "−" : "+"}{v.by} <Icon name="close" /></>}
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
        onPointerDown={(e) => press(e.timeStamp)}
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
        {phase !== "done" && results.length === 0 && <span className="pointer-events-none absolute inset-x-3 bottom-2 text-center text-sm font-bold text-white/90">{t(mode === "laser" ? "history.arcade.ps.hintLaser" : "history.arcade.ps.hint")}</span>}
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
