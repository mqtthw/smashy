"use client";
// React! (the Arcade, lib/reactionTest.ts has the rules): a character stands (or falls) doing nothing, then at a random
// moment starts one of the moves slow enough to react to; press as soon as you see it. Drawn from the game: the
// standing and falling loops from Does it kill?'s files, the move and its hitboxes from Guess the move's
// (MoveReplay.tsx), played at the game's own 60 frames a second. Your time is counted from the moment the move's first
// frame was drawn, in frames.
import Icon from "@/components/ui/Icon";
import GameStage from "@/components/arcade/GameStage";
import Link from "next/link";
import { drawFrameAt } from "@/lib/frameLoop";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { Pips, Reveal } from "@/components/arcade/ArcadeBits";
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
import { padEdges } from "@/lib/gamepad";
import { EndCard, GoButton, SAID, StartCard, useBackFromAway } from "@/components/arcade/TrainerCards";
import { usePad } from "@/components/arcade/usePad";
import { sharpen } from "@/lib/sharpCanvas";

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
/** How long a round's result stays up before the next round starts by itself. */
const MOVE_ON_MS = 2600;
/** Game frames as seconds, for a result a new player can read ("0.27"). */
const secs = (frames: number) => (Math.max(0, frames) / 60).toFixed(2);

type Phase = "loading" | "waiting" | "move" | "done";
type Round = { move: ReactMove; wait: number };
type Files = { idle: Outlines | null; moves: MoveFile | null };

/** The character standing or falling, or on frame `f` of the move with its hitboxes. */
function draw(ctx: CanvasRenderingContext2D, round: Round, files: Files, f: number | null) {
  sharpen(ctx, W, H);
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

/** A first round dealt before the first draw, for a game that starts at once. */
const firstRound = (): Round => nextRound(MOVES, Math.random, null);

/** `autoStart` (round 1552): no start card; the first move is already waiting. The front page's Play button uses it. */
export default function ReactionTest({ autoStart = false }: { autoStart?: boolean } = {}) {
  const t = useT();
  const look = GAME_LOOK.react;
  const [first] = useState(() => (autoStart ? firstRound() : null));
  const [started, setStarted] = useState(autoStart);
  const [round, setRound] = useState<Round | null>(first);
  const [phase, setPhase] = useState<Phase>("loading");
  const [verdicts, setVerdicts] = useState<Verdict[]>([]);
  const [over, setOver] = useState(false);
  // round 1364: the moves asked, in order, for the end card's move-by-move list.
  const [askedMoves, setAskedMoves] = useState<ReactMove[]>(first ? [first.move] : []);
  const [bestStored, setBest] = useStoredState("arcade.react.best", "0");
  const best = Number(bestStored) || 0;
  // The best when this round began (round 1625: "New best!"); a game that starts at once has no start card to note it.
  const [before, setBefore] = useState(autoStart ? best : 0);
  // Read through a ref (round 1625): saving a new best must not run the last try's effect again, which dealt an 11th try.
  const bestNow = useRef(best);
  useEffect(() => {
    bestNow.current = best;
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  // The round as it runs, read by the animation and the press (no re-render a frame).
  const live = useRef<{ phase: Phase; shownAt: number | null; pressedAt: number | null }>({ phase: "loading", shownAt: null, pressedAt: null });
  // The round already judged. Next keeps a page you leave and runs its effects again when you come back, which played the
  // round again and added an 11th try.
  const judged = useRef<Round | null>(null);
  const results = useMemo(() => verdicts.map((v) => v.kind === "in"), [verdicts]);
  const score = results.filter(Boolean).length;
  const finished = over;

  const begin = useCallback((last: ReactMove | null) => {
    const r = nextRound(MOVES, Math.random, last);
    setRound(r);
    setAskedMoves((list) => (last ? [...list, r.move] : [r.move]));
    setPhase("loading");
  }, []);

  const end = useCallback((of: Round, v: Verdict) => {
    if (live.current.phase === "done") return;
    judged.current = of;
    live.current.phase = "done";
    setPhase("done");
    setVerdicts((list) => {
      const next = [...list, v];
      const got = next.filter((x) => x.kind === "in").length;
      if (next.length >= ROUND && got > bestNow.current) setBest(String(got));
      return next;
    });
  }, [setBest]);

  const press = useCallback((at: number) => {
    const s = live.current;
    if (!round || (s.phase !== "waiting" && s.phase !== "move")) return;
    s.pressedAt = at;
    end(round, judge(round.move.data, s.shownAt, at));
  }, [round, end]);

  // The round: load its files, wait (standing), play the move, then let it finish after it's judged.
  useEffect(() => {
    if (!round || judged.current === round) return;
    // Set here and not where the round is dealt: until this runs, the last round's frame loop is still going, and it
    // would take this one for its own (as in Parry.tsx).
    live.current = { phase: "loading", shownAt: null, pressedAt: null };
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
      if (moveFrom) f = drawFrameAt(now - moveFrom) + 1;
      if (s.phase === "move" && f !== null && f >= round.move.data.start + LATE_AFTER) end(round, { kind: "missed" });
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

  // A controller (round 1358): any button is a press, timed at the screen frame it was read on.
  const padOn = usePad((now, was, at) => {
    if (padEdges(now, was).any && (phase === "waiting" || phase === "move")) press(at);
  });

  // A round's result moves on by itself (round 1559: ten rounds were ten extra presses on Next); Next still skips
  // the wait. Long enough to read the plain line.
  const next = useCallback(() => {
    if (verdicts.length >= ROUND) setOver(true);
    else begin(round?.move ?? null);
  }, [verdicts.length, round, begin]);
  useEffect(() => {
    if (phase !== "done" || over) return;
    const id = setTimeout(next, MOVE_ON_MS);
    return () => clearTimeout(id);
  }, [phase, over, next]);

  useBackFromAway(() => {
    if (!round || (live.current.phase !== "waiting" && live.current.phase !== "move")) return;
    const r = nextRound(MOVES, Math.random, round.move);
    setRound(r);
    setAskedMoves((list) => [...list.slice(0, -1), r.move]);
    setPhase("loading");
  });

  const restart = () => {
    setBefore(best);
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
      <StartCard style={style} how={t("history.arcade.react.how")} best={best} total={ROUND} onPlay={() => { setStarted(true); begin(null); setBefore(best); }} />
    );
  }
  const median = medianFrames(verdicts);
  if (finished) {
    return (
      <EndCard
        style={style}
        results={results}
        rank={t(score >= 8 ? "history.arcade.react.rank.top" : score >= 5 ? "history.arcade.react.rank.good" : "history.arcade.react.rank.low")}
        detail={median !== null && <p className="mt-1 text-sm">{t("history.arcade.react.median", { n: median, ms: Math.round((median * 1000) / 60) })}</p>}
        best={Math.max(best, score)}
        before={before}
        onAgain={restart}
        onShare={share}
        actions={/* On the front page (round 1559): the way on, up here; it was under the list of ten moves, off the screen. */
          autoStart && <Link href="/arcade" className="btn btn-md btn-outline">{t("history.arcade.more")} <Icon name="arrowRight" /></Link>}
      >
        {verdicts.map((v, i) => {
          const m = askedMoves[i];
          if (!m) return null;
          return (
            <li key={i} className="flex justify-between gap-3">
              <span>{t("history.arcade.fq.of", { char: characterName("melee", m.who) ?? m.who, move: t(MOVE[m.move] ?? "history.arcade.mv.fair") })} <span className="text-muted">· {t("history.arcade.fq.frame", { n: m.data.start })}</span></span>
              <span className={`tabular-nums font-semibold ${v.kind === "in" ? "text-success" : "text-danger"}`}>{v.kind === "in" || v.kind === "late" ? `${v.frames} ` : ""}<Icon name={v.kind === "in" ? "check" : "close"} /></span>
            </li>
          );
        })}
      </EndCard>
    );
  }

  const last = phase === "done" ? verdicts.at(-1) : undefined;
  const m = round?.move;
  const said = m ? { who: characterName("melee", m.who) ?? m.who, move: t(MOVE[m.move] ?? "history.arcade.mv.fair"), start: m.data.start } : null;
  const shownAt = Math.min(verdicts.length - (phase === "done" ? 1 : 0), ROUND - 1);
  return (
    <GameStage style={style} ratio={W / H} bar={
      <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-meta font-semibold text-muted">{t("history.arcade.fq.progress", { n: shownAt + 1, total: ROUND })}</p>
          <Pips results={results} total={ROUND} />
        </div>
    }>
      <button
        type="button"
        onPointerDown={(e) => press(e.timeStamp)}
        onClick={(e) => e.detail === 0 && press(e.timeStamp)}
        onContextMenu={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()} // the focus stays on Next
        onKeyDown={(e) => (e.key === " " || e.key === "Enter") && e.preventDefault()}
        aria-disabled={phase === "done" || phase === "loading"}
        aria-label={t("history.arcade.react.press")}
        className={`arcade-stage-screen relative block w-full select-none overflow-hidden rounded border border-white/15 bg-(--inset) aria-disabled:cursor-default ${phase === "waiting" || phase === "move" ? "touch-none" : "touch-manipulation"}`}
      >
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />
        <span className="pointer-events-none absolute left-3 top-2 text-sm font-bold text-white/80">
          {phase === "loading" ? t("history.arcade.react.loading") : phase === "done" ? "" : t("history.arcade.react.wait")}
        </span>
        {/* What to do, on the picture itself (round 1558): it was a small grey line under the picture, which full
            screen (every phone, and the front page's Play button) leaves out, so a first-time player saw a figure
            and "Wait for it…" and nothing saying to press. */}
        {(phase === "waiting" || phase === "move") && (
          <span className="pointer-events-none absolute inset-x-3 bottom-2 text-center text-sm font-bold text-white/90">{t("history.arcade.react.hint")}</span>
        )}
      </button>
      {last && said && (
        <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
          <div id={SAID} className="min-w-0 flex-1 basis-60">
            {/* Plain words first (round 1559): how long you took and how long you had, in seconds. The frame data,
                which only means something to players who know it, follows in small print. */}
            <p className={`text-base font-bold ${last.kind === "in" ? "text-success" : "text-danger"}`}>
              {last.kind === "in" || last.kind === "late"
                ? t(last.kind === "in" ? "history.arcade.react.plain.in" : "history.arcade.react.plain.late", { took: secs(last.frames), had: secs(said.start - 1) })
                : last.kind === "missed"
                  ? t("history.arcade.react.plain.missed", { had: secs(said.start - 1) })
                  : t("history.arcade.react.plain.early")}
            </p>
            <p className="text-meta text-muted">
              {last.kind === "early"
                ? t("history.arcade.react.early", said)
                : last.kind === "missed"
                  ? t("history.arcade.react.missed", said)
                  : t(last.kind === "in" ? "history.arcade.react.in" : "history.arcade.react.late", { ...said, n: last.frames })}
            </p>
          </div>
          <GoButton onGo={next} stage describedBy={SAID} className="btn btn-md btn-inverse">
            {t(verdicts.length >= ROUND ? "history.arcade.sets.results" : "history.arcade.hl.next")}
          </GoButton>
        </Reveal>
      )}
      {/* Under the result (as the replay quizzes since round 1347): above it, it pushed Next off a laptop's screen. */}
      <DetailSwitch />
      {padOn && <p className="text-meta text-muted">{t("history.arcade.pad.react")} {t("history.arcade.pad.start")}</p>}
      <p className="text-meta text-muted">{t("history.arcade.react.note")}</p>
    </GameStage>
  );
}
