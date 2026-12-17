"use client";
// Read the ledge (round 1386; lib/ledge.ts has the rules, lib/ledge.data.ts the numbers from the game's files): an
// Ultimate fighter hangs on the ledge for a moment you can't count, then gets up, rolls, attacks, jumps or lets go. Name
// which as fast as you can (number keys, ↑ jump, ↓ let go, the stick and A, or the buttons); the time runs from the
// option's first frame to the answer.
// Drawn from the game: the outlines are traced from Ultimate's own models and animations (tools/ultimate-files). The
// stage's edge is drawn where the hanging animation puts the ledge (the fighter's origin), and each way up carries the
// fighter onto the stage as the animation does. The ledge jump's rise and letting go are the game moving the fighter,
// so they are stepped with the fighter's own numbers (ledge-jump height, its speed over the stage, gravity, fall speed).
import GameStage from "@/components/arcade/GameStage";
import { drawFrameAt } from "@/lib/frameLoop";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import DetailSwitch from "@/components/arcade/DetailSwitch";
import { Confetti, Pips, Reveal } from "@/components/arcade/ArcadeBits";
import { usePad } from "@/components/arcade/usePad";
import { showToast } from "@/components/ui/Toaster";
import { characterName } from "@/lib/characters";
import { PAD_PUSH, type Pad } from "@/lib/gamepad";
import { useT } from "@/lib/i18n/client";
import { LEDGE_CAST } from "@/lib/ledge.data";
import { LEDGE_OPTIONS, LEDGE_ROUND, OPTION_STATE, airY, jumpSpeed, nextLedge, type LedgeOption, type LedgePick, type LedgeWho } from "@/lib/ledge";
import { figuresReady, loadOutlines, loopFrame, paintFigure, type Outlines } from "@/lib/outlines";
import { ultScale } from "@/lib/ultScale.data";
import { drawMoveFx, loadMoveFx, type MoveFx } from "@/lib/ultEffects";
import { intangibleTint, partnerTint } from "@/lib/ultIntangible";
import { useStoredState } from "@/lib/useStoredState";
import { sharpen } from "@/lib/sharpCanvas";

const W = 480;
const H = 300;
/** The ledge's corner on the picture, and game units to pixels. */
const EDGE_X = 150;
const TOP = 180;
const K = 2.9;
/** The floor's outline from the ledge's corner inward (game units, across into the stage and up): Battlefield's main floor
 *  corners (79.99, 0), (79.99, -8.32), (64.39, -25.1), (41.42, -40.12) in battle_common.lvd, from its ledge. */
const STAGE_UNDER: readonly (readonly [number, number])[] = [[0, 0], [0, -8.32], [15.6, -25.1], [38.57, -40.12]];
const PLAIN = "#e8ecff";
const GOOD = "#ffd166";
const BAD = "#ff5a4f";
/** From the fighter showing to the hang's own wait starting. */
const READY_MS = 600;

type Phase = "loading" | "hang" | "go" | "done";
/** The answer (null: none) and how long after the option started (ms; null: before it started). */
type Verdict = { said: LedgeOption | null; ms: number | null };
type Live = { phase: Phase; shownAt: number | null; startAt: number | null; said: LedgeOption | null; answerAt: number | null; verdict: Verdict | null };
const fresh = (): Live => ({ phase: "loading", shownAt: null, startAt: null, said: null, answerAt: null, verdict: null });
const since = (ms: number, frames: number) => Math.min(frames, drawFrameAt(ms) + 1);
const KEYS: Record<string, LedgeOption> = { "1": "climb", "2": "roll", "3": "attack", "4": "jump", "5": "drop", ArrowUp: "jump", ArrowDown: "drop" };
const won = (pick: LedgePick, v: Verdict) => v.said === pick.option && v.ms !== null;

/** How long an option runs (frames) before the next can start: its animation, or the jump's flight, or a fall. */
function runFrames(pick: LedgePick) {
  const c = LEDGE_CAST[pick.who];
  if (pick.option === "jump") return c.frames.Jump + (2 * jumpSpeed(c.jumpY, c.gravity)) / c.gravity + 20;
  if (pick.option === "drop") return 50;
  return c.frames[OPTION_STATE[pick.option]];
}

function draw(ctx: CanvasRenderingContext2D, pick: LedgePick, file: Outlines | null, s: Live, now: number) {
  const c = LEDGE_CAST[pick.who];
  // Round 1510: the fighter at the game's own size for it (fighter_param.prc scale, lib/ultScale.data.ts): its pictures
  // and what's measured on them (where it hangs) are at the model's size. The jump's rise and the fall are the game
  // moving the fighter in game units, so they aren't.
  const size = ultScale(pick.who);
  sharpen(ctx, W, H);
  ctx.clearRect(0, 0, W, H);
  // The stage (round 1512): the game's own floor shape under the ledge, from Battlefield's main floor
  // (stage/common/shared/param/battle_common.lvd, COL_00_Ring01; Final Destination's floor is the same curve): the wall
  // drops 8.32 units below the ledge, then slants in under the stage. Its top runs on to the picture's edge.
  ctx.fillStyle = "rgba(190,200,255,0.12)";
  ctx.beginPath();
  ctx.moveTo(W, TOP);
  for (const [x, y] of STAGE_UNDER) ctx.lineTo(EDGE_X + x * K, TOP - y * K);
  ctx.lineTo(W, TOP - STAGE_UNDER[STAGE_UNDER.length - 1][1] * K);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(190,200,255,0.4)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  STAGE_UNDER.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, EDGE_X + x * K, TOP - y * K));
  ctx.stroke();
  ctx.fillStyle = "rgba(190,200,255,0.5)";
  ctx.fillRect(EDGE_X, TOP, W - EDGE_X - 16, 3);
  let state = "Hang";
  let frame = loopFrame(file, "Hang");
  let x = 0;
  let y = 0;
  if (s.startAt !== null) {
    const ms = Math.max(0, now - s.startAt);
    const e = (ms * 60) / 1000;
    if (pick.option === "jump") {
      if (e < c.frames.Jump) [state, frame] = ["Jump", since(ms, c.frames.Jump)];
      else {
        const t = e - c.frames.Jump;
        const v = jumpSpeed(c.jumpY, c.gravity);
        const up = airY(t, v, c.gravity, c.fall);
        x = c.jumpX * t;
        if (t > v / c.gravity && up <= 0) [state, frame, y] = ["Wait", loopFrame(file, "Wait"), 0];
        else {
          y = up;
          [state, frame] = t < c.frames.Jump2 ? ["Jump2", Math.floor(t) + 1] : ["Fall", loopFrame(file, "Fall")];
        }
      }
    } else if (pick.option === "drop") {
      [state, frame, x, y] = ["Fall", loopFrame(file, "Fall"), c.hangX * size, c.hangBottom * size + 1 + airY(e, 0, c.gravity, c.fall)];
    } else {
      state = OPTION_STATE[pick.option];
      frame = since(ms, c.frames[state]);
    }
  }
  const tint = s.verdict && s.verdict.said ? (won(pick, s.verdict) ? GOOD : BAD) : PLAIN;
  ctx.save();
  ctx.translate(EDGE_X + x * K, TOP - y * K);
  paintFigure(ctx, file, `ult-ledge:${pick.who}`, state, Math.max(1, frame), (K * size) / (file?.unit ?? 4), tint, tint, intangibleTint(pick.who, state, Math.max(1, frame)), partnerTint(pick.who, state, Math.max(1, frame)));
  if (s.startAt !== null && (pick.option === "climb" || pick.option === "roll" || pick.option === "attack") && state === OPTION_STATE[pick.option])
    drawMoveFx(ctx, ledgeFx[`${pick.who}.ledge-${pick.option}`] ?? null, Math.max(1, frame), 0, 0, K * size);
  ctx.restore();
}

// Round 1433: each way up's ground dust (and Donkey Kong's ledge-attack flash), from the fighter's own script for it
// (tools/ultimate-files/movefx.py --ledge), on the animation's frames. The ledge jump's script has none.
const ledgeFx: Record<string, MoveFx | null> = {};
const needLedgeFx = (who: string) => {
  for (const o of ["climb", "roll", "attack"]) {
    const name = `${who}.ledge-${o}`;
    if (name in ledgeFx) continue;
    ledgeFx[name] = null;
    loadMoveFx(who, `ledge-${o}`).then((f) => (ledgeFx[name] = f));
  }
};

export default function LedgeRead() {
  const t = useT();
  const look = GAME_LOOK.ledge;
  const [started, setStarted] = useState(false);
  const [pick, setPick] = useState<LedgePick | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [asked, setAsked] = useState(0);
  const [results, setResults] = useState<{ pick: LedgePick; verdict: Verdict }[]>([]);
  const [over, setOver] = useState(false);
  const [bestStored, setBest] = useStoredState("arcade.ledge.best", "0");
  const best = Number(bestStored) || 0;
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live>(fresh());
  const hits = useMemo(() => results.map((r) => won(r.pick, r.verdict)), [results]);
  const score = hits.filter(Boolean).length;
  const reads = results.filter((r) => won(r.pick, r.verdict)).map((r) => r.verdict.ms!);
  const avg = reads.length ? Math.round(reads.reduce((a, b) => a + b, 0) / reads.length) : null;

  const begin = useCallback((last: LedgePick | null) => {
    setPick(nextLedge(Math.random, last ?? undefined));
    setAsked((n) => (last ? n + 1 : 1));
    setPhase("loading");
  }, []);

  const record = useCallback((p: LedgePick, verdict: Verdict) => {
    setResults((list) => {
      const next = [...list, { pick: p, verdict }];
      const got = next.filter((x) => won(x.pick, x.verdict)).length;
      if (next.length >= LEDGE_ROUND && got > Number(bestStored)) setBest(String(got));
      return next;
    });
  }, [bestStored, setBest]);

  const answer = useCallback((at: number, option: LedgeOption) => {
    const s = live.current;
    if ((s.phase !== "hang" && s.phase !== "go") || s.said) return;
    s.said = option;
    s.answerAt = at;
  }, []);

  useEffect(() => {
    if (!pick) return;
    live.current = fresh();
    let on = true;
    let raf = 0;
    let file: Outlines | null = null;
    let loaded = false;
    let loadedAt = 0;
    needLedgeFx(pick.who);
    loadOutlines(pick.who, "ultimate/ledge").then((o) => {
      if (on) {
        file = o;
        loaded = true;
        loadedAt = performance.now();
      }
    });
    const tick = (now: number) => {
      if (!on) return;
      const s = live.current;
      if (s.phase === "loading" && loaded && figuresReady([file], performance.now() - loadedAt)) {
        s.phase = "hang";
        s.shownAt = now;
        setPhase("hang");
      }
      if (s.phase === "hang" && s.shownAt !== null && now - s.shownAt >= READY_MS + pick.hangMs) {
        s.phase = "go";
        s.startAt = now;
        setPhase("go");
      }
      if (s.said && !s.verdict && s.answerAt !== null) {
        s.verdict = { said: s.said, ms: s.startAt === null || s.answerAt < s.startAt ? null : Math.round(s.answerAt - s.startAt) };
        record(pick, s.verdict);
      }
      // The option, plus half a second; that long to answer.
      if (s.phase === "go" && s.startAt !== null && now - s.startAt >= ((runFrames(pick) + 30) * 1000) / 60) {
        if (!s.verdict) {
          s.verdict = { said: null, ms: null };
          record(pick, s.verdict);
        }
        s.phase = "done";
        setPhase("done");
      }
      const ctx = canvas.current?.getContext("2d");
      if (ctx && loaded) draw(ctx, pick, file, s, now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      on = false;
      cancelAnimationFrame(raf);
    };
  }, [pick, record]);

  useEffect(() => {
    if (!started || over) return;
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const option = KEYS[e.key];
      if (!option) return;
      e.preventDefault();
      answer(e.timeStamp, option);
    };
    window.addEventListener("keydown", onDown);
    return () => window.removeEventListener("keydown", onDown);
  }, [started, over, answer]);

  // A controller: up jumps, down lets go, toward the stage rolls, away gets up, A attacks.
  const padOn = usePad((now, was, at) => {
    const side = (q: Pad): LedgeOption | null => (q.y >= PAD_PUSH ? "jump" : q.y <= -PAD_PUSH ? "drop" : q.x >= PAD_PUSH ? "roll" : q.x <= -PAD_PUSH ? "climb" : null);
    const s = side(now);
    if (s && s !== side(was)) answer(at, s);
    else if (now.a && !was.a) answer(at, "attack");
  });

  const restart = () => {
    setResults([]);
    setOver(false);
    begin(null);
  };
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${t(look.title)} ${score}/${results.length}\n${hits.map((a) => (a ? "🟩" : "🟥")).join("")}\nhttps://smashy.gg/arcade/ledge`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };
  const name = (w: LedgeWho) => characterName("ultimate", w) ?? w;
  const optionName = (o: LedgeOption) => t(`history.arcade.lg.${o}`);
  const verdictText = (p: LedgePick, v: Verdict) => {
    if (!v.said) return t("history.arcade.lg.slow", { way: optionName(p.option) });
    if (v.ms === null) return t("history.arcade.lg.guess", { way: optionName(p.option) });
    if (v.said === p.option) return t("history.arcade.lg.ok", { way: optionName(p.option), ms: v.ms });
    return t("history.arcade.tr.wrong", { way: optionName(p.option), said: optionName(v.said) });
  };

  const style = { "--tile": look.color } as React.CSSProperties;
  if (!started) {
    return (
      <div className="arcade-start flex flex-col gap-3 p-4 sm:p-5" style={style}>
        <p className="text-sm">{t("history.arcade.lg.how")}</p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => { setStarted(true); begin(null); }} className="arcade-promo-btn arcade-start-play">{t("history.arcade.play")} →</button>
          {best > 0 && <span className="arcade-start-best">★ {t("history.arcade.sets.best", { n: best, total: LEDGE_ROUND })}</span>}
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
            <p className="mt-1 text-lg font-bold">{t(score >= 8 ? "history.arcade.lc.rank.top" : score >= 5 ? "history.arcade.lc.rank.good" : "history.arcade.lg.rank.low")}</p>
            {avg !== null && <p className="mt-1 text-sm text-muted">{t("history.arcade.tr.avg", { ms: avg })}</p>}
          </div>
          <Pips results={hits} total={results.length} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={restart} autoFocus className="arcade-promo-btn arcade-start-play">{t("history.arcade.hl.again")} →</button>
          <span className="arcade-start-best">★ {t("history.arcade.sets.best", { n: Math.max(best, score), total: LEDGE_ROUND })}</span>
          <button type="button" onClick={share} className="btn btn-md btn-outline">{t("history.arcade.share")}</button>
        </div>
        <ul className="flex flex-col gap-0.5 text-sm">
          {results.map(({ pick: p, verdict: v }, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span>{name(p.who)} · {optionName(p.option)}</span>
              <span className={`tabular-nums font-semibold ${won(p, v) ? "text-success" : "text-danger"}`}>{won(p, v) ? `${v.ms} ms` : t("history.arcade.tr.r.miss")}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const last = phase === "done" ? results.at(-1) : undefined;
  const label = phase === "loading" ? t("history.arcade.react.loading") : pick ? name(pick.who) : "";
  return (
    <GameStage style={style} ratio={W / H} bar={
      <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-meta font-semibold text-muted">{t("history.arcade.fq.progress", { n: Math.min(Math.max(1, asked), LEDGE_ROUND), total: LEDGE_ROUND })}</p>
          <Pips results={hits} total={LEDGE_ROUND} />
        </div>
    }>
      <div data-phase={phase} className="arcade-stage-screen relative block w-full select-none overflow-hidden rounded-lg border border-white/15 bg-[#0d0b2a]">
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" aria-label={t("history.arcade.lg.press")} role="img" />
        <span className="pointer-events-none absolute left-3 top-2 text-sm font-bold text-white/80">{label}</span>
      </div>
      <DetailSwitch />
      {phase !== "done" && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {LEDGE_OPTIONS.map((o, i) => (
            <button key={o} type="button" className="btn btn-md btn-outline" onPointerDown={(e) => answer(e.timeStamp, o)} onKeyDown={(e) => e.key === " " && answer(e.timeStamp, o)}>
              <span aria-hidden="true" className="text-muted">{i + 1}</span> {optionName(o)}
            </button>
          ))}
        </div>
      )}
      {phase !== "done" && <p className="text-meta text-muted">{t("history.arcade.lg.hint")}</p>}
      {last && (
        <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
          <p className="text-sm font-semibold">{verdictText(last.pick, last.verdict)}</p>
          <button type="button" onClick={() => (results.length >= LEDGE_ROUND ? setOver(true) : begin(last.pick))} autoFocus className="btn btn-md btn-inverse">
            {t(results.length >= LEDGE_ROUND ? "history.arcade.sets.results" : "history.arcade.hl.next")}
          </button>
        </Reveal>
      )}
      {padOn && <p className="text-meta text-muted">{t("history.arcade.lg.pad")} {t("history.arcade.pad.start")}</p>}
      <p className="text-meta text-muted">{t("history.arcade.lg.note")} {t("history.arcade.ultIntangible")}</p>
    </GameStage>
  );
}
