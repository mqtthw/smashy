"use client";
// React! (the Arcade, lib/reactionTest.ts has the rules): a character stands (or falls) doing nothing, then at a random
// moment starts one of the moves slow enough to react to; press as soon as you see it. Drawn from the game: the
// standing and falling loops from Does it kill?'s files, the move and its hitboxes from Guess the move's
// (MoveReplay.tsx), played at the game's own 60 frames a second. Your time is counted from the moment the move's first
// frame was drawn, in frames.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { Confetti, Pips, Reveal } from "@/components/arcade/ArcadeBits";
import { MOVE_STATES, loadMoves, type MoveFile } from "@/components/arcade/MoveReplay";
import { showToast } from "@/components/ui/Toaster";
import { characterName } from "@/lib/characters";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";
import type { MoveKey } from "@/lib/meleeMoves.data";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { loadOutlines, loopFrame, paintFigure, picturesReady, type Outlines } from "@/lib/outlines";
import { LATE_AFTER, ROUND, judge, medianFrames, nextRound, reactableMoves, type ReactMove, type Verdict } from "@/lib/reactionTest";
import { useStoredState } from "@/lib/useStoredState";

const MOVE: Partial<Record<MoveKey, MessageKey>> = {
  utilt: "history.arcade.mv.utilt", fsmash: "history.arcade.mv.fsmash", usmash: "history.arcade.mv.usmash", dsmash: "history.arcade.mv.dsmash",
  nair: "history.arcade.mv.nair", fair: "history.arcade.mv.fair", bair: "history.arcade.mv.bair", uair: "history.arcade.mv.uair", dair: "history.arcade.mv.dair",
};
const HIT_COLORS = ["#ff5a4f", "#ffd447", "#5ad1ff", "#7dff9a", "#c58bff", "#ffa040"];
const W = 480;
const H = 300;
/** Pixels a game unit. */
const K = 6.5;
const MOVES = reactableMoves();

type Phase = "loading" | "waiting" | "move" | "done";
type Round = { move: ReactMove; wait: number };
type Files = { idle: Outlines | null; moves: MoveFile | null };

/** The character standing or falling, or on frame `f` of the move with its hitboxes. */
function draw(ctx: CanvasRenderingContext2D, round: Round, files: Files, f: number | null) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const air = round.move.air;
  const ox = W * 0.42;
  const oy = air ? H * 0.68 : H - 44; // where the feet are
  if (!air) {
    ctx.fillStyle = "rgba(190,200,255,0.35)";
    ctx.fillRect(0, oy, W, 2);
  }
  const who = round.move.who;
  ctx.save();
  ctx.translate(ox, oy);
  if (f === null) {
    const state = air ? "Fall" : "Wait";
    paintFigure(ctx, files.idle, `kill:${who}`, state, loopFrame(files.idle, state), K / (files.idle?.unit ?? 4), "#e8ecff");
  } else {
    const state = MOVE_STATES[round.move.move];
    const n = files.moves?.states[state]?.length ?? 1;
    paintFigure(ctx, files.moves, `moves:${who}`, state, Math.min(f, n), K / (files.moves?.unit ?? 4), "#e8ecff");
  }
  ctx.restore();
  if (f === null) return;
  for (const [x, y, r, hit, px, py] of files.moves?.hits[round.move.move]?.find(([at]) => at === f)?.[1] ?? []) {
    const color = HIT_COLORS[hit % HIT_COLORS.length];
    const R = Math.max(2, r * K);
    const [cx, cy] = [ox + x * K, oy - y * K];
    ctx.beginPath();
    if (px === undefined || py === undefined) ctx.arc(cx, cy, R, 0, Math.PI * 2);
    else {
      const [bx, by] = [ox + px * K, oy - py * K];
      const a = Math.atan2(cy - by, cx - bx);
      ctx.arc(cx, cy, R, a - Math.PI / 2, a + Math.PI / 2);
      ctx.arc(bx, by, R, a + Math.PI / 2, a + (Math.PI * 3) / 2);
      ctx.closePath();
    }
    ctx.fillStyle = `${color}66`;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
}

export default function ReactionTest() {
  const t = useT();
  const look = GAME_LOOK.react;
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState<Round | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [verdicts, setVerdicts] = useState<Verdict[]>([]);
  const [over, setOver] = useState(false);
  const [bestStored, setBest] = useStoredState("arcade.react.best", "0");
  const best = Number(bestStored) || 0;
  const canvas = useRef<HTMLCanvasElement>(null);
  // The round as it runs, read by the animation and the press (no re-render a frame).
  const live = useRef<{ phase: Phase; shownAt: number | null; pressedAt: number | null }>({ phase: "loading", shownAt: null, pressedAt: null });
  const results = useMemo(() => verdicts.map((v) => v.kind === "in"), [verdicts]);
  const score = results.filter(Boolean).length;
  const finished = over;

  const begin = useCallback((last: ReactMove | null) => {
    setRound(nextRound(MOVES, Math.random, last));
    setPhase("loading");
    live.current = { phase: "loading", shownAt: null, pressedAt: null };
  }, []);

  const end = useCallback((v: Verdict) => {
    if (live.current.phase === "done") return;
    live.current.phase = "done";
    setPhase("done");
    setVerdicts((list) => {
      const next = [...list, v];
      const got = next.filter((x) => x.kind === "in").length;
      if (next.length >= ROUND && got > Number(bestStored)) setBest(String(got));
      return next;
    });
  }, [bestStored, setBest]);

  const press = useCallback((at: number) => {
    const s = live.current;
    if (!round || (s.phase !== "waiting" && s.phase !== "move")) return;
    s.pressedAt = at;
    end(judge(round.move.data, s.shownAt, at));
  }, [round, end]);

  // The round: load its files, wait (standing), play the move, then let it finish after it's judged.
  useEffect(() => {
    if (!round) return;
    let on = true;
    let raf = 0;
    let files: Files | null = null;
    let waitFrom = 0;
    let moveFrom = 0;
    Promise.all([loadOutlines(round.move.who, "kill"), loadMoves(round.move.who)]).then(([idle, moves]) => {
      if (on) files = { idle, moves };
    });
    const tick = (now: number) => {
      if (!on) return;
      const ctx = canvas.current?.getContext("2d");
      const s = live.current;
      if (s.phase === "loading" && files) {
        const state = MOVE_STATES[round.move.move];
        const ready = picturesReady(files.idle, round.move.air ? "Fall" : "Wait") && picturesReady(files.moves, state);
        if (ready) {
          s.phase = "waiting";
          setPhase("waiting");
          waitFrom = now;
        }
      }
      if (s.phase === "waiting" && now - waitFrom >= round.wait) {
        s.phase = "move";
        setPhase("move");
        moveFrom = now;
        s.shownAt = now; // drawn on this frame
      }
      let f: number | null = null;
      if (moveFrom) f = Math.floor(((now - moveFrom) * 60) / 1000) + 1;
      if (s.phase === "move" && f !== null && f >= round.move.data.start + LATE_AFTER) end({ kind: "missed" });
      if (ctx && files) draw(ctx, round, files, f === null ? null : Math.min(f, round.move.data.total));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      on = false;
      cancelAnimationFrame(raf);
    };
  }, [round, end]);

  // Any key (but Tab, and not one held down) counts as a press while a round runs.
  useEffect(() => {
    if (phase !== "waiting" && phase !== "move") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.key === "Tab" || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      press(e.timeStamp);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, press]);

  const restart = () => {
    setVerdicts([]);
    setOver(false);
    begin(null);
  };
  const share = async () => {
    const m = medianFrames(verdicts);
    try {
      await navigator.clipboard.writeText(`${t(look.title)} ${score}/${verdicts.length}${m !== null ? ` · ${t("history.arcade.react.frames", { n: m })}` : ""}\n${results.map((a) => (a ? "🟩" : "🟥")).join("")}\nhttps://smashy.gg/arcade/react`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };

  const style = { "--tile": look.color } as React.CSSProperties;
  if (!started) {
    return (
      <div className="arcade-start flex flex-col gap-3 p-4 sm:p-5" style={style}>
        <p className="text-sm">{t("history.arcade.react.how")}</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => { setStarted(true); begin(null); }} className="arcade-promo-btn arcade-start-play">{t("history.arcade.play")} →</button>
          {best > 0 && <span className="arcade-start-best">★ {t("history.arcade.sets.best", { n: best, total: ROUND })}</span>}
        </div>
      </div>
    );
  }
  const median = medianFrames(verdicts);
  if (finished) {
    return (
      <div className="arcade-pop arcade-start relative flex flex-col gap-4 p-4 sm:p-5" role="status" style={style}>
        {score >= 8 && <Confetti />}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-5xl font-black italic tabular-nums leading-none"><span className="arcade-bump">{score}</span><span className="text-2xl text-muted">/{verdicts.length}</span></p>
            <p className="mt-1 text-lg font-bold">{t(score >= 8 ? "history.arcade.react.rank.top" : score >= 5 ? "history.arcade.react.rank.good" : "history.arcade.react.rank.low")}</p>
            {median !== null && <p className="mt-1 text-sm">{t("history.arcade.react.median", { n: median, ms: Math.round((median * 1000) / 60) })}</p>}
          </div>
          <Pips results={results} total={verdicts.length} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={restart} autoFocus className="arcade-promo-btn arcade-start-play">{t("history.arcade.hl.again")} →</button>
          <span className="arcade-start-best">★ {t("history.arcade.sets.best", { n: Math.max(best, score), total: ROUND })}</span>
          <button type="button" onClick={share} className="btn btn-md btn-outline">{t("history.arcade.share")}</button>
        </div>
      </div>
    );
  }

  const last = phase === "done" ? verdicts.at(-1) : undefined;
  const m = round?.move;
  const said = m ? { who: characterName("melee", m.who) ?? m.who, move: t(MOVE[m.move] ?? "history.arcade.mv.fair"), start: m.data.start } : null;
  const shownAt = Math.min(verdicts.length - (phase === "done" ? 1 : 0), ROUND - 1);
  return (
    <div className="flex flex-col gap-3" style={style}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta font-semibold text-muted">{t("history.arcade.fq.progress", { n: shownAt + 1, total: ROUND })}</p>
        <Pips results={results} total={ROUND} />
      </div>
      <button
        type="button"
        onPointerDown={(e) => press(e.timeStamp)}
        onKeyDown={(e) => e.preventDefault()}
        disabled={phase === "done" || phase === "loading"}
        aria-label={t("history.arcade.react.press")}
        className="relative block w-full overflow-hidden rounded-lg border border-white/15 bg-[#0d0b2a] disabled:cursor-default"
      >
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />
        <span className="pointer-events-none absolute left-3 top-2 text-sm font-bold text-white/80">
          {phase === "loading" ? t("history.arcade.react.loading") : phase === "done" ? "" : t("history.arcade.react.wait")}
        </span>
      </button>
      <DetailSwitch />
      {phase !== "done" && <p className="text-meta text-muted">{t("history.arcade.react.hint")}</p>}
      {last && said && (
        <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
          <p className="text-sm font-semibold">
            {last.kind === "early"
              ? t("history.arcade.react.early", said)
              : last.kind === "missed"
                ? t("history.arcade.react.missed", said)
                : t(last.kind === "in" ? "history.arcade.react.in" : "history.arcade.react.late", { ...said, n: last.frames })}
          </p>
          <button type="button" onClick={() => (verdicts.length >= ROUND ? setOver(true) : begin(m ?? null))} autoFocus className="btn btn-md btn-inverse">
            {t(verdicts.length >= ROUND ? "history.arcade.sets.results" : "history.arcade.hl.next")}
          </button>
        </Reveal>
      )}
      <p className="text-meta text-muted">{t("history.arcade.react.note")}</p>
    </div>
  );
}
