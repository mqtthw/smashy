"use client";
// The L-cancel trainer (the Arcade, lib/lcancel.ts has the rules): a character hangs in the air, then falls doing an
// aerial; press just before they land. Drawn from the game like React!: the falling and standing loops from Does it
// kill?'s files, the aerial from Guess the move's, at the game's own 60 frames a second. After each one a strip shows
// the frames around the landing, the seven that count, and where the press came. The view follows the character, as
// the game's camera would: they stay put on screen while height marks slide past, until the floor rises into sight.
import Icon from "@/components/ui/Icon";
import GameStage from "@/components/arcade/GameStage";
import { drawFrameAt } from "@/lib/frameLoop";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { Picker, Pips, Reveal } from "@/components/arcade/ArcadeBits";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { MOVE_STATES, loadMoves, type MoveFile } from "@/components/arcade/MoveReplay";
import { EndCard, GoButton, SAID, StartCard, useBackFromAway } from "@/components/arcade/TrainerCards";
import { usePad } from "@/components/arcade/usePad";
import { showToast } from "@/components/ui/Toaster";
import { characterName } from "@/lib/characters";
import { stockIconUrl } from "@/lib/mainBadge";
import { padEdges } from "@/lib/gamepad";
import type { MessageKey } from "@/lib/i18n/base";
import { useT } from "@/lib/i18n/client";
import { LCANCEL_CAST, LCANCEL_ROUND, MISSED_AFTER, judgeCancel, lagAfter, nextDrop, pressFrame, type CancelVerdict, type Drop, type LcancelWho } from "@/lib/lcancel";
import { LCANCEL_WINDOW, type Aerial } from "@/lib/lcancel.data";
import { loadOutlines, loopFrame, paintFigure, picturesReady, type Outlines } from "@/lib/outlines";
import { useLinkPick } from "@/lib/useLinkPick";
import { useStoredState } from "@/lib/useStoredState";
import { sharpen } from "@/lib/sharpCanvas";

const MOVE: Record<Aerial, MessageKey> = { nair: "history.arcade.mv.nair", fair: "history.arcade.mv.fair", bair: "history.arcade.mv.bair", uair: "history.arcade.mv.uair", dair: "history.arcade.mv.dair" };
const W = 480;
const H = 320;
/** Pixels a game unit. */
const K = 5;
const FLOOR = H - 62;
/** The feet are never drawn higher than this: above it the view follows them down. */
const FEET_TOP = 118;
/** How long they hang before the fall: a random time between these (milliseconds), so it can't be timed by rhythm. */
const HANG_MIN = 700;
const HANG_MAX = 1900;

type Phase = "loading" | "hang" | "fall" | "done";
type Round = { drop: Drop; hang: number };
type Files = { idle: Outlines | null; moves: MoveFile | null };
type Result = { verdict: CancelVerdict; press: number | null };

/** The character on frame `f` of the fall (null: hanging before it), and after a round its strip of frames. */
function draw(ctx: CanvasRenderingContext2D, round: Round, files: Files, f: number | null, result: Result | null, color: string) {
  sharpen(ctx, W, H);
  ctx.clearRect(0, 0, W, H);
  const d = round.drop;
  const landed = f !== null && f >= d.land;
  const y = f === null ? d.height : landed ? 0 : d.ys[f - 1];
  const feet = Math.max(FEET_TOP, FLOOR - y * K);
  const floor = feet + y * K;
  // Height marks every ten units, so the fall shows while the floor is still out of sight.
  ctx.fillStyle = "rgba(190,200,255,0.16)";
  for (let m = 10; m < d.height + 30; m += 10) {
    const my = floor - m * K;
    if (my > 0 && my < floor) {
      ctx.fillRect(40, my, 22, 2);
      ctx.fillRect(W - 62, my, 22, 2);
    }
  }
  ctx.fillStyle = "rgba(190,200,255,0.5)";
  if (floor < H) ctx.fillRect(40, floor, W - 80, 3);
  ctx.save();
  ctx.translate(W / 2, feet);
  const state = MOVE_STATES[d.move];
  const length = files.moves?.states[state]?.length ?? 1;
  if (landed) paintFigure(ctx, files.idle, `kill:${d.who}`, "Wait", loopFrame(files.idle, "Wait"), K / (files.idle?.unit ?? 4), "#e8ecff");
  else if (f === null || f > length) paintFigure(ctx, files.idle, `kill:${d.who}`, "Fall", loopFrame(files.idle, "Fall"), K / (files.idle?.unit ?? 4), "#e8ecff");
  else paintFigure(ctx, files.moves, `moves:${d.who}`, state, f, K / (files.moves?.unit ?? 4), "#e8ecff");
  ctx.restore();
  if (!result) return;
  // The strip: the twelve frames up to the landing and the four after; the frames that count filled in; the press marked.
  const from = d.land - 11;
  const cells = 16;
  const cw = 22;
  const x0 = (W - cells * cw) / 2;
  const y0 = H - 40;
  for (let i = 0; i < cells; i++) {
    const frame = from + i;
    const counts = frame <= d.land && frame > d.land - LCANCEL_WINDOW;
    ctx.fillStyle = counts ? color : "rgba(255,255,255,0.14)";
    ctx.fillRect(x0 + i * cw + 1, y0, cw - 2, 14);
    if (frame === d.land) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x0 + i * cw + 1, y0 + 16, cw - 2, 3);
    }
  }
  if (result.press !== null) {
    const i = Math.max(-1, Math.min(cells, result.press - from));
    const cx = x0 + i * cw + cw / 2;
    ctx.fillStyle = result.verdict.kind === "in" ? "#ffffff" : "#ff5a4f";
    ctx.beginPath();
    ctx.moveTo(cx - 7, y0 - 14);
    ctx.lineTo(cx + 7, y0 - 14);
    ctx.lineTo(cx, y0 - 3);
    ctx.closePath();
    ctx.fill();
  }
}

export default function LCancel() {
  const t = useT();
  const look = GAME_LOOK.lcancel;
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState<Round | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [results, setResults] = useState<{ drop: Drop; result: Result }[]>([]);
  const [over, setOver] = useState(false);
  const [before, setBefore] = useState(0); // the best when this round began (round 1625: "New best!")
  // Round 1696: one character to practice, or all of them ("all"). The best is shared: the window is the same for everyone.
  const [whoStored, setWho] = useStoredState("arcade.lcancel.who", "all");
  const who = (LCANCEL_CAST as string[]).includes(whoStored) ? (whoStored as LcancelWho) : null;
  useLinkPick(LCANCEL_CAST, setWho);
  const [bestStored, setBest] = useStoredState("arcade.lcancel.best", "0");
  const best = Number(bestStored) || 0;
  // Read through a ref (round 1625): saving a new best must not run the last try's effect again, which dealt an 11th try.
  const bestNow = useRef(best);
  useEffect(() => {
    bestNow.current = best;
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  // The round as it runs, read by the animation and the press (no re-render a frame).
  const live = useRef<{ phase: Phase; fallAt: number | null; result: Result | null }>({ phase: "loading", fallAt: null, result: null });
  // The round already judged. Next keeps a page you leave and runs its effects again when you come back, which played the
  // round again and added an 11th try.
  const judged = useRef<Round | null>(null);
  const hits = useMemo(() => results.map((r) => r.result.verdict.kind === "in"), [results]);
  const score = hits.filter(Boolean).length;

  const begin = useCallback((last: Drop | null) => {
    setRound({ drop: nextDrop(Math.random, last, who), hang: Math.round(HANG_MIN + Math.random() * (HANG_MAX - HANG_MIN)) });
    setPhase("loading");
  }, [who]);

  const end = useCallback((of: Round, result: Result) => {
    if (live.current.phase === "done") return;
    judged.current = of;
    const { drop } = of;
    live.current.phase = "done";
    live.current.result = result;
    setPhase("done");
    setResults((list) => {
      const next = [...list, { drop, result }];
      const got = next.filter((x) => x.result.verdict.kind === "in").length;
      if (next.length >= LCANCEL_ROUND && got > bestNow.current) setBest(String(got));
      return next;
    });
  }, [setBest]);

  const press = useCallback((at: number) => {
    const s = live.current;
    if (!round || (s.phase !== "hang" && s.phase !== "fall")) return;
    // Before the fall starts counts as the earliest press there is.
    const frame = s.fallAt === null ? 1 : pressFrame(s.fallAt, at);
    end(round, { verdict: judgeCancel(round.drop.land, frame), press: frame });
  }, [round, end]);

  // The round: load its files, hang, fall, land; it plays on to the landing after it's judged.
  useEffect(() => {
    if (!round || judged.current === round) return;
    // Set here and not where the round is dealt: until this runs, the last fall's frame loop is still going, and it
    // would take this one for its own (as in Parry.tsx).
    live.current = { phase: "loading", fallAt: null, result: null };
    let on = true;
    let raf = 0;
    let files: Files | null = null;
    let hangFrom = 0;
    let fallFrom = 0;
    const d = round.drop;
    Promise.all([loadOutlines(d.who, "kill"), loadMoves(d.who)]).then(([idle, moves]) => {
      if (on) files = { idle, moves };
    });
    const tick = (now: number) => {
      if (!on) return;
      const ctx = canvas.current?.getContext("2d");
      const s = live.current;
      if (s.phase === "loading" && files && picturesReady(files.idle, "Fall") && picturesReady(files.idle, "Wait") && picturesReady(files.moves, MOVE_STATES[d.move])) {
        s.phase = "hang";
        setPhase("hang");
        hangFrom = now;
      }
      if (s.phase === "hang" && now - hangFrom >= round.hang) {
        s.phase = "fall";
        setPhase("fall");
        fallFrom = now;
        s.fallAt = now; // drawn on this frame
      }
      // Judged early (a press while hanging): the fall still plays, from now.
      if (s.phase === "done" && !fallFrom && hangFrom) fallFrom = now;
      const f = fallFrom ? drawFrameAt(now - fallFrom) + 1 : null;
      if (s.phase === "fall" && f !== null && f >= d.land + MISSED_AFTER) end(round, { verdict: { kind: "missed" }, press: null });
      if (ctx && files) draw(ctx, round, files, f, f !== null && f >= d.land ? s.result : null, look.color);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      on = false;
      cancelAnimationFrame(raf);
    };
  }, [round, end, look.color]);

  // Any key (but Tab, and not one held down) is the press while a round runs.
  useEffect(() => {
    if (phase !== "hang" && phase !== "fall") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.key === "Tab" || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      press(e.timeStamp);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, press]);

  // A controller: any button, timed at the screen frame it was read on.
  const padOn = usePad((now, was, at) => {
    if (padEdges(now, was).any && (phase === "hang" || phase === "fall")) press(at);
  });

  useBackFromAway(() => {
    if (round && (live.current.phase === "hang" || live.current.phase === "fall")) begin(round.drop);
  });

  const restart = () => {
    setBefore(best);
    setResults([]);
    setOver(false);
    begin(null);
  };
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${t(look.title)} ${score}/${results.length}\n${hits.map((a) => (a ? "🟩" : "🟥")).join("")}\nhttps://smashy.gg/arcade/l-cancel`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };
  const said = (drop: Drop) => ({ who: characterName("melee", drop.who) ?? drop.who, move: t(MOVE[drop.move]) });
  const verdictText = (drop: Drop, v: CancelVerdict) =>
    v.kind === "in"
      ? t("history.arcade.lc.in", { ...said(drop), n: v.before, lag: drop.lag, half: lagAfter(drop.lag, true) })
      : v.kind === "early"
        ? t("history.arcade.lc.early", { ...said(drop), n: v.by, lag: drop.lag })
        : v.kind === "late"
          ? t("history.arcade.lc.late", { ...said(drop), n: v.by, lag: drop.lag })
          : t("history.arcade.lc.missed", { ...said(drop), lag: drop.lag });

  const style = { "--tile": look.color } as React.CSSProperties;
  const picker = <Picker label={t("history.arcade.di.victim")} options={[{ key: "all", label: t("history.arcade.lc.all") }, ...LCANCEL_CAST.map((c) => ({ key: c as string, label: characterName("melee", c) ?? c, icon: stockIconUrl({ game: "melee", character: c }) }))]} value={who ?? "all"} onPick={setWho} />;
  if (!started) {
    return (
      <div className="flex flex-col gap-3">
        {picker}
        <StartCard style={style} how={t("history.arcade.lc.how")} best={best} total={LCANCEL_ROUND} onPlay={() => { setStarted(true); begin(null); setBefore(best); }} />
      </div>
    );
  }
  if (over) {
    return (
      <EndCard
        style={style}
        results={hits}
        rank={t(score >= 8 ? "history.arcade.lc.rank.top" : score >= 5 ? "history.arcade.lc.rank.good" : "history.arcade.lc.rank.low")}
        best={Math.max(best, score)}
        before={before}
        onAgain={restart}
        onShare={share}
      >
        {results.map(({ drop, result: { verdict: v } }, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span>{t("history.arcade.fq.of", { char: said(drop).who, move: said(drop).move })}</span>
            <span className={`tabular-nums font-semibold ${v.kind === "in" ? "text-success" : "text-danger"}`}>
              {v.kind === "in" ? <>{lagAfter(drop.lag, true)} <Icon name="check" /></> : v.kind === "early" ? <>−{v.by} <Icon name="close" /></> : v.kind === "late" ? <>+{v.by} <Icon name="close" /></> : <Icon name="close" />}
            </span>
          </li>
        ))}
      </EndCard>
    );
  }

  const last = phase === "done" ? results.at(-1) : undefined;
  const shownAt = Math.min(results.length - (phase === "done" ? 1 : 0), LCANCEL_ROUND - 1);
  return (
    <GameStage style={style} ratio={W / H} bar={
      <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-meta font-semibold text-muted">{t("history.arcade.fq.progress", { n: shownAt + 1, total: LCANCEL_ROUND })}</p>
          <Pips results={hits} total={LCANCEL_ROUND} />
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
        aria-label={t("history.arcade.lc.press")}
        className={`arcade-stage-screen relative block w-full select-none overflow-hidden rounded border border-white/15 bg-(--inset) aria-disabled:cursor-default ${phase === "hang" || phase === "fall" ? "touch-none" : "touch-manipulation"}`}
      >
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />
        <span className="pointer-events-none absolute left-3 top-2 text-sm font-bold text-white/80">
          {phase === "loading" ? t("history.arcade.react.loading") : round && phase !== "done" ? `${said(round.drop).who}: ${said(round.drop).move}${round.drop.fast ? ` · ${t("history.arcade.lc.fast")}` : ""}` : ""}
        </span>
        {/* On the picture (as React! since round 1558): full screen, on every phone, leaves out the line under it. */}
        {phase === "hang" && <span className="pointer-events-none absolute inset-x-3 bottom-2 text-center text-sm font-bold text-white/90">{t("history.arcade.lc.hint")}</span>}
      </button>
      {last && (
        <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
          <p id={SAID} className="text-sm font-semibold">{verdictText(last.drop, last.result.verdict)}</p>
          <GoButton onGo={() => (results.length >= LCANCEL_ROUND ? setOver(true) : begin(last.drop))} stage describedBy={SAID} className="btn btn-md btn-inverse">
            {t(results.length >= LCANCEL_ROUND ? "history.arcade.sets.results" : "history.arcade.hl.next")}
          </GoButton>
        </Reveal>
      )}
      {/* Under the result (as the replay quizzes since round 1347): above it, it pushed Next off a laptop's screen. */}
      <DetailSwitch />
      {padOn && <p className="text-meta text-muted">{t("history.arcade.pad.react")} {t("history.arcade.pad.start")}</p>}
      <p className="text-meta text-muted">{t("history.arcade.lc.note")}</p>
    </GameStage>
  );
}
