"use client";
// The short hop trainer (the Arcade, lib/shortHop.ts has the rules): a character stands; press and let go fast enough
// and they short hop, hold too long and they full hop. Drawn from the game: standing, the jump squat (the game plays
// the landing animation for it), the jump, the fall and the landing, at the game's 60 frames a second, flown with the
// character's own speeds. A strip under the floor shows the jump squat's frames and how many the button was held.
import GameStage from "@/components/arcade/GameStage";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { Confetti, Pips, Reveal } from "@/components/arcade/ArcadeBits";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { usePad } from "@/components/arcade/usePad";
import { showToast } from "@/components/ui/Toaster";
import { characterName } from "@/lib/characters";
import { useT } from "@/lib/i18n/client";
import { loadOutlines, loopFrame, paintFigure, picturesReady, type Outlines } from "@/lib/outlines";
import { HOP_ROUND, heldFrames, hopFlight, judgeHop, nextHopper, type HopWho } from "@/lib/shortHop";
import { HOP_CHARS, type HopChar } from "@/lib/shortHop.data";
import { useStoredState } from "@/lib/useStoredState";
import { sharpen } from "@/lib/sharpCanvas";

const W = 480;
const H = 340;
/** Pixels a game unit. */
const K = 4;
const FLOOR = H - 56;

type Phase = "loading" | "ready" | "squat" | "air" | "done";
type Verdict = ReturnType<typeof judgeHop>;
type Live = { phase: Phase; downAt: number | null; held: number | null; verdict: Verdict | null; ys: number[] };

function draw(ctx: CanvasRenderingContext2D, who: HopWho, c: HopChar, files: Outlines | null, s: Live, f: number | null, color: string) {
  sharpen(ctx, W, H);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "rgba(190,200,255,0.5)";
  ctx.fillRect(40, FLOOR, W - 80, 3);
  // How high a short hop and a full hop reach, as two faint lines.
  for (const [short, dash] of [[true, [3, 5]], [false, [8, 6]]] as const) {
    const top = Math.max(...hopFlight(c, short));
    ctx.strokeStyle = short ? color : "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(60, FLOOR - top * K);
    ctx.lineTo(W - 60, FLOOR - top * K);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const scale = K / (files?.unit ?? 4);
  const key = `hop:${who}`;
  let y = 0;
  let state = "Wait";
  let frame = loopFrame(files, "Wait");
  if (f !== null) {
    const air = f - c.squat; // 1 on the first airborne frame
    if (f <= c.squat) [state, frame] = ["Landing", f];
    else if (air < s.ys.length) {
      y = s.ys[air - 1];
      const n = files?.states.JumpF?.length ?? 1;
      [state, frame] = air <= n ? ["JumpF", air] : ["Fall", loopFrame(files, "Fall")];
    } else if (air - s.ys.length < c.landing) {
      const n = files?.states.Landing?.length ?? 1;
      [state, frame] = ["Landing", Math.min(n, Math.round(((air - s.ys.length + 1) * n) / c.landing))];
    }
  }
  ctx.save();
  ctx.translate(W / 2, FLOOR - y * K);
  paintFigure(ctx, files, key, state, Math.max(1, frame), scale, "#e8ecff");
  ctx.restore();
  // The jump squat's frames, and after a hop the frames the button was held.
  const cells = c.squat + 3;
  const cw = 26;
  const x0 = (W - cells * cw) / 2;
  const y0 = H - 34;
  for (let i = 0; i < cells; i++) {
    ctx.fillStyle = i < c.squat ? color : "rgba(255,255,255,0.14)";
    ctx.fillRect(x0 + i * cw + 1, y0, cw - 2, 14);
  }
  if (s.verdict) {
    const held = Math.min(cells, s.verdict.held ?? cells);
    ctx.fillStyle = s.verdict.short ? "#ffffff" : "#ff5a4f";
    ctx.fillRect(x0 + 1, y0 + 18, Math.max(4, held * cw - 2), 5);
  }
}

export default function ShortHop() {
  const t = useT();
  const look = GAME_LOOK.shorthop;
  const [started, setStarted] = useState(false);
  const [who, setWho] = useState<HopWho | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [results, setResults] = useState<{ who: HopWho; verdict: Verdict }[]>([]);
  const [over, setOver] = useState(false);
  const [asked, setAsked] = useState(0);
  const [bestStored, setBest] = useStoredState("arcade.shorthop.best", "0");
  const best = Number(bestStored) || 0;
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live>({ phase: "loading", downAt: null, held: null, verdict: null, ys: [] });
  const hits = useMemo(() => results.map((r) => r.verdict.short), [results]);
  const score = hits.filter(Boolean).length;

  const begin = useCallback((last: HopWho | null) => {
    setWho(nextHopper(Math.random, last));
    setAsked((n) => (last ? n + 1 : 1));
    setPhase("loading");
    live.current = { phase: "loading", downAt: null, held: null, verdict: null, ys: [] };
  }, []);

  /** The jump is decided: let go in time, or the squat ended with the button still down. */
  const decide = useCallback((hopper: HopWho, held: number | null) => {
    const s = live.current;
    if (s.verdict) return;
    const verdict = judgeHop(HOP_CHARS[hopper].squat, held);
    s.verdict = verdict;
    s.ys = hopFlight(HOP_CHARS[hopper], verdict.short);
    setResults((list) => {
      const next = [...list, { who: hopper, verdict }];
      const got = next.filter((x) => x.verdict.short).length;
      if (next.length >= HOP_ROUND && got > Number(bestStored)) setBest(String(got));
      return next;
    });
  }, [bestStored, setBest]);

  const down = useCallback((at: number) => {
    const s = live.current;
    if (s.phase !== "ready") return;
    s.phase = "squat";
    s.downAt = at;
    setPhase("squat");
  }, []);
  const up = useCallback((at: number) => {
    const s = live.current;
    if (!who || s.downAt === null || s.held !== null || s.verdict) return;
    s.held = heldFrames(at - s.downAt);
    decide(who, s.held);
  }, [who, decide]);

  useEffect(() => {
    if (!who) return;
    let on = true;
    let raf = 0;
    let files: Outlines | null = null;
    let loaded = false;
    const c: HopChar = HOP_CHARS[who];
    loadOutlines(who, "hop").then((o) => {
      if (on) {
        files = o;
        loaded = true;
      }
    });
    const tick = (now: number) => {
      if (!on) return;
      const ctx = canvas.current?.getContext("2d");
      const s = live.current;
      if (s.phase === "loading" && loaded && (!files || ["Wait", "JumpF", "Fall", "Landing"].every((st) => picturesReady(files, st)))) {
        s.phase = "ready";
        setPhase("ready");
      }
      const f = s.downAt === null ? null : Math.floor(((now - s.downAt) * 60) / 1000) + 1;
      // The squat is over with the button still down: a full hop.
      if (f !== null && f > c.squat && !s.verdict) decide(who, null);
      if (s.phase === "squat" && f !== null && f > c.squat) {
        s.phase = "air";
        setPhase("air");
      }
      if (s.phase === "air" && f !== null && f - c.squat >= s.ys.length + c.landing) {
        s.phase = "done";
        setPhase("done");
      }
      if (ctx && loaded) draw(ctx, who, c, files, s, s.phase === "done" ? null : f, look.color);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      on = false;
      cancelAnimationFrame(raf);
    };
  }, [who, decide, look.color]);

  // Any key (but Tab) is the jump button: down starts the jump squat, up lets go.
  useEffect(() => {
    if (phase !== "ready" && phase !== "squat") return;
    const ok = (e: KeyboardEvent) => !(e.key === "Tab" || e.metaKey || e.ctrlKey || e.altKey);
    const onDown = (e: KeyboardEvent) => {
      if (!ok(e)) return;
      e.preventDefault();
      if (!e.repeat) down(e.timeStamp);
    };
    const onUp = (e: KeyboardEvent) => ok(e) && up(e.timeStamp);
    const onPointerUp = (e: PointerEvent) => up(e.timeStamp);
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [phase, down, up]);

  // A controller: any button is the jump button, read once a screen frame.
  const padOn = usePad((now, was, at) => {
    const [is, had] = [now.a || now.other, was.a || was.other];
    if (is && !had) down(at);
    else if (!is && had) up(at);
  });

  const restart = () => {
    setResults([]);
    setOver(false);
    begin(null);
  };
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${t(look.title)} ${score}/${results.length}\n${hits.map((a) => (a ? "🟩" : "🟥")).join("")}\nhttps://smashy.gg/arcade/short-hop`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };
  const name = (w: HopWho) => characterName("melee", w) ?? w;
  const verdictText = (w: HopWho, v: Verdict) =>
    v.short ? t("history.arcade.sh.short", { who: name(w), n: v.held ?? 0, squat: v.squat }) : v.held === null ? t("history.arcade.sh.fullHeld", { who: name(w), squat: v.squat }) : t("history.arcade.sh.full", { who: name(w), n: v.held, squat: v.squat });

  const style = { "--tile": look.color } as React.CSSProperties;
  if (!started) {
    return (
      <div className="arcade-start flex flex-col gap-3 p-4 sm:p-5" style={style}>
        <p className="text-sm">{t("history.arcade.sh.how")}</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => { setStarted(true); begin(null); }} className="arcade-promo-btn arcade-start-play">{t("history.arcade.play")} →</button>
          {best > 0 && <span className="arcade-start-best">★ {t("history.arcade.sets.best", { n: best, total: HOP_ROUND })}</span>}
        </div>
      </div>
    );
  }
  if (over) {
    return (
      <div className="arcade-pop arcade-start relative flex flex-col gap-4 p-4 sm:p-5" role="status" style={style}>
        {score >= 8 && <Confetti />}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-5xl font-black italic tabular-nums leading-none"><span className="arcade-bump">{score}</span><span className="text-2xl text-muted">/{results.length}</span></p>
            <p className="mt-1 text-lg font-bold">{t(score >= 8 ? "history.arcade.lc.rank.top" : score >= 5 ? "history.arcade.lc.rank.good" : "history.arcade.sh.rank.low")}</p>
          </div>
          <Pips results={hits} total={results.length} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={restart} autoFocus className="arcade-promo-btn arcade-start-play">{t("history.arcade.hl.again")} →</button>
          <span className="arcade-start-best">★ {t("history.arcade.sets.best", { n: Math.max(best, score), total: HOP_ROUND })}</span>
          <button type="button" onClick={share} className="btn btn-md btn-outline">{t("history.arcade.share")}</button>
        </div>
        <ul className="flex flex-col gap-0.5 text-sm">
          {results.map(({ who: w, verdict: v }, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span>{name(w)}</span>
              <span className={`tabular-nums font-semibold ${v.short ? "text-success" : "text-danger"}`}>{v.held === null ? `${v.squat}+` : v.held}/{v.squat} {v.short ? "✓" : "✗"}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const last = phase === "done" ? results.at(-1) : undefined;
  return (
    <GameStage style={style} ratio={W / H} bar={
      <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-meta font-semibold text-muted">{t("history.arcade.fq.progress", { n: Math.min(Math.max(1, asked), HOP_ROUND), total: HOP_ROUND })}</p>
          <Pips results={hits} total={HOP_ROUND} />
        </div>
    }>
      <button
        type="button"
        onPointerDown={(e) => down(e.timeStamp)}
        onKeyDown={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
        disabled={phase === "done" || phase === "loading"}
        aria-label={t("history.arcade.sh.press")}
        className="arcade-stage-screen relative block w-full touch-none select-none overflow-hidden rounded-lg border border-white/15 bg-[#0d0b2a] disabled:cursor-default"
      >
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />
        <span className="pointer-events-none absolute left-3 top-2 text-sm font-bold text-white/80">
          {phase === "loading" ? t("history.arcade.react.loading") : who ? t("history.arcade.sh.label", { who: name(who), squat: HOP_CHARS[who].squat }) : ""}
        </span>
      </button>
      <DetailSwitch />
      {phase !== "done" && <p className="text-meta text-muted">{t("history.arcade.sh.hint")}</p>}
      {last && (
        <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
          <p className="text-sm font-semibold">{verdictText(last.who, last.verdict)}</p>
          <button type="button" onClick={() => (results.length >= HOP_ROUND ? setOver(true) : begin(last.who))} autoFocus className="btn btn-md btn-inverse">
            {t(results.length >= HOP_ROUND ? "history.arcade.sets.results" : "history.arcade.hl.next")}
          </button>
        </Reveal>
      )}
      {padOn && <p className="text-meta text-muted">{t("history.arcade.sh.pad")} {t("history.arcade.pad.start")}</p>}
      <p className="text-meta text-muted">{t("history.arcade.sh.note")}</p>
    </GameStage>
  );
}
