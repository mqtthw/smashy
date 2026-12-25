"use client";
// Read the getup and Read the dodge (round 1387; lib/floorRead.ts has the rules, lib/floor.data.ts the animations'
// lengths from the game's files). An Ultimate fighter lies on the floor (or holds shield) for a moment you can't count,
// then gets up in place, rolls either way or attacks (or rolls either way or spot dodges); name it as fast as you can.
// The time runs from the option's first frame to the answer.
// Drawn from the game: the outlines are traced from Ultimate's own models and animations (tools/ultimate-files); the
// rolls travel as the animations carry them. The game's files don't say where the shield bubble sits, so the shielding
// fighter is drawn in the shield's color instead, as in the parry trainer.
import Icon, { type IconName } from "@/components/ui/Icon";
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
import { FLOOR_CAST } from "@/lib/floor.data";
import { FLOOR_OPTIONS, FLOOR_ROUND, FLOOR_START, nextFloor, optionState, type FloorMode, type FloorOption, type FloorPick, type FloorWho } from "@/lib/floorRead";
import { PAD_PUSH, type Pad } from "@/lib/gamepad";
import { useT } from "@/lib/i18n/client";
import { figuresReady, loadOutlines, loopFrame, paintFigure, type Outlines } from "@/lib/outlines";
import { ultScale } from "@/lib/ultScale.data";
import { drawMoveFx, loadMoveFx, type MoveFx } from "@/lib/ultEffects";
import { intangibleTint, partnerTint } from "@/lib/ultIntangible";
import { useStoredState } from "@/lib/useStoredState";
import { sharpen } from "@/lib/sharpCanvas";

const W = 480;
const H = 300;
const FLOOR = H - 70;
const PLAIN = "#e8ecff";
const SHIELD = "#5ab8ff";
const GOOD = "#ffd166";
const BAD = "#ff5a4f";
const READY_MS = 600;

type Phase = "loading" | "wait" | "go" | "done";
type Verdict = { said: FloorOption | null; ms: number | null };
type Live = { phase: Phase; shownAt: number | null; startAt: number | null; said: FloorOption | null; answerAt: number | null; verdict: Verdict | null };
const fresh = (): Live => ({ phase: "loading", shownAt: null, startAt: null, said: null, answerAt: null, verdict: null });
const since = (ms: number, frames: number) => Math.min(frames, drawFrameAt(ms) + 1);
const ARROWS: Record<string, FloorOption> = { ArrowLeft: "left", ArrowRight: "right" };
const won = (pick: FloorPick, v: Verdict) => v.said === pick.option && v.ms !== null;
const ICON: Record<FloorOption, IconName> = { left: "arrowLeft", right: "arrowRight", stand: "arrowDown", spot: "arrowDown", attack: "arrowUp" };

// Round 1434: each option's own effects from the fighter's script for it (tools/ultimate-files/movefx.py --floor): the
// ground dust, and the flash a roll or spot dodge starts with (sys_smash_flash, as the scripts call it).
const floorFx: Record<string, MoveFx | null> = {};
const FLOOR_FX_STATES = ["Stand", "GetupF", "GetupB", "GetupAttack", "RollF", "RollB", "Spot"];
const needFloorFx = (who: string) => {
  for (const st of FLOOR_FX_STATES) {
    const name = `${who}.floor-${st}`;
    if (name in floorFx) continue;
    floorFx[name] = null;
    loadMoveFx(who, `floor-${st}`).then((f) => (floorFx[name] = f));
  }
};

// Round 1510: one zoom for every fighter, each at the game's own size for it (lib/ultScale.data.ts), as in UltTech.tsx.
const K = Math.min(3.6, ...Object.entries(FLOOR_CAST).map(([who, c]) => (W - 40) / ((c.front + c.back) * ultScale(who) + 10)));

function draw(ctx: CanvasRenderingContext2D, mode: FloorMode, pick: FloorPick, file: Outlines | null, s: Live, now: number) {
  const c = FLOOR_CAST[pick.who];
  const k = K * ultScale(pick.who);
  sharpen(ctx, W, H);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "rgba(190,200,255,0.5)";
  ctx.fillRect(24, FLOOR, W - 48, 3);
  let state = FLOOR_START[mode];
  let frame = loopFrame(file, state);
  let color = mode === "dodge" ? SHIELD : PLAIN;
  if (s.startAt !== null) {
    state = optionState(mode, pick.option, pick.flip);
    frame = since(now - s.startAt, c.frames[state]);
    color = PLAIN;
  }
  if (s.verdict && s.verdict.said) color = won(pick, s.verdict) ? GOOD : BAD;
  ctx.save();
  ctx.translate(W / 2, FLOOR);
  if (pick.flip) ctx.scale(-1, 1);
  paintFigure(ctx, file, `ult-floor:${pick.who}`, state, Math.max(1, frame), k / (file?.unit ?? 4), color, color, intangibleTint(pick.who, state, Math.max(1, frame)), partnerTint(pick.who, state, Math.max(1, frame)));
  if (s.startAt !== null) drawMoveFx(ctx, floorFx[`${pick.who}.floor-${state}`] ?? null, Math.max(1, frame), 0, 0, k);
  ctx.restore();
}

export default function FloorRead({ mode }: { mode: FloorMode }) {
  const t = useT();
  const look = mode === "getup" ? GAME_LOOK.getup : GAME_LOOK.dodge;
  const p = mode === "getup" ? "gu" : "dg";
  const options = FLOOR_OPTIONS[mode];
  const [started, setStarted] = useState(false);
  const [pick, setPick] = useState<FloorPick | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [asked, setAsked] = useState(0);
  const [results, setResults] = useState<{ pick: FloorPick; verdict: Verdict }[]>([]);
  const [over, setOver] = useState(false);
  const [before, setBefore] = useState(0); // the best when this round began (round 1625: "New best!")
  const [bestStored, setBest] = useStoredState(`arcade.${mode}.best`, "0");
  const best = Number(bestStored) || 0;
  // Read through a ref (round 1625): saving a new best must not run the last try's effect again, which dealt an 11th try.
  const bestNow = useRef(best);
  useEffect(() => {
    bestNow.current = best;
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live>(fresh());
  // The try already judged. Next keeps a page you leave and runs its effects again when you come back, which played the
  // try again and added an 11th try.
  const judged = useRef<FloorPick | null>(null);
  const hits = useMemo(() => results.map((r) => won(r.pick, r.verdict)), [results]);
  const score = hits.filter(Boolean).length;
  const reads = results.filter((r) => won(r.pick, r.verdict)).map((r) => r.verdict.ms!);
  const avg = reads.length ? Math.round(reads.reduce((a, b) => a + b, 0) / reads.length) : null;

  const begin = useCallback((last: FloorPick | null) => {
    setPick(nextFloor(mode, Math.random, last ?? undefined));
    setAsked((n) => (last ? n + 1 : 1));
    setPhase("loading");
  }, [mode]);

  const record = useCallback((q: FloorPick, verdict: Verdict) => {
    judged.current = q;
    setResults((list) => {
      const next = [...list, { pick: q, verdict }];
      const got = next.filter((x) => won(x.pick, x.verdict)).length;
      if (next.length >= FLOOR_ROUND && got > bestNow.current) setBest(String(got));
      return next;
    });
  }, [setBest]);

  const answer = useCallback((at: number, option: FloorOption) => {
    const s = live.current;
    if ((s.phase !== "wait" && s.phase !== "go") || s.said) return;
    s.said = option;
    s.answerAt = at;
  }, []);

  useEffect(() => {
    if (!pick) return;
    if (judged.current === pick) {
      // Left while the result was still playing: go straight to Next.
      live.current.phase = "done";
      setPhase("done");
      return;
    }
    live.current = fresh();
    let on = true;
    let raf = 0;
    let file: Outlines | null = null;
    let loaded = false;
    let loadedAt = 0;
    needFloorFx(pick.who);
    loadOutlines(pick.who, "ultimate/floor").then((o) => {
      if (on) {
        file = o;
        loaded = true;
        loadedAt = performance.now();
      }
    });
    const run = FLOOR_CAST[pick.who].frames[optionState(mode, pick.option, pick.flip)];
    const tick = (now: number) => {
      if (!on) return;
      const s = live.current;
      if (s.phase === "loading" && loaded && figuresReady([file], performance.now() - loadedAt)) {
        s.phase = "wait";
        s.shownAt = now;
        setPhase("wait");
      }
      if (s.phase === "wait" && s.shownAt !== null && now - s.shownAt >= READY_MS + pick.waitMs) {
        s.phase = "go";
        s.startAt = now;
        setPhase("go");
      }
      if (s.said && !s.verdict && s.answerAt !== null) {
        s.verdict = { said: s.said, ms: s.startAt === null || s.answerAt < s.startAt ? null : Math.round(s.answerAt - s.startAt) };
        record(pick, s.verdict);
      }
      if (s.phase === "go" && s.startAt !== null && now - s.startAt >= ((run + 30) * 1000) / 60) {
        if (!s.verdict) {
          s.verdict = { said: null, ms: null };
          record(pick, s.verdict);
        }
        s.phase = "done";
        setPhase("done");
      }
      const ctx = canvas.current?.getContext("2d");
      if (ctx && loaded) draw(ctx, mode, pick, file, s, now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      on = false;
      cancelAnimationFrame(raf);
    };
  }, [pick, mode, record]);

  // Keys: the number shown on each button, ← and → for the rolls, ↓ for in place (or the spot dodge), ↑ the attack.
  useEffect(() => {
    if (!started || over) return;
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      const option =
        ARROWS[e.key] ?? (n >= 1 && n <= options.length ? options[n - 1] : e.key === "ArrowDown" ? (mode === "getup" ? "stand" : "spot") : e.key === "ArrowUp" && mode === "getup" ? "attack" : undefined);
      if (!option) return;
      e.preventDefault();
      answer(e.timeStamp, option);
    };
    window.addEventListener("keydown", onDown);
    return () => window.removeEventListener("keydown", onDown);
  }, [started, over, mode, options, answer]);

  const padOn = usePad((now, was, at) => {
    const side = (q: Pad): FloorOption | null =>
      q.x >= PAD_PUSH ? "right" : q.x <= -PAD_PUSH ? "left" : q.y <= -PAD_PUSH ? (mode === "getup" ? "stand" : "spot") : null;
    const s = side(now);
    if (s && s !== side(was)) answer(at, s);
    else if (mode === "getup" && now.a && !was.a) answer(at, "attack");
  });

  useBackFromAway(() => {
    const s = live.current;
    if (!pick || (s.phase !== "wait" && s.phase !== "go") || s.said || s.verdict) return;
    setPick(nextFloor(mode, Math.random, pick));
    setPhase("loading");
  });

  const restart = () => {
    setBefore(best);
    setResults([]);
    setOver(false);
    begin(null);
  };
  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${t(look.title)} ${score}/${results.length}\n${hits.map((a) => (a ? "🟩" : "🟥")).join("")}\nhttps://smashy.gg/arcade/${mode}`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };
  const name = (w: FloorWho) => characterName("ultimate", w) ?? w;
  const optionName = (o: FloorOption) => t(`history.arcade.${p}.${o}` as Parameters<typeof t>[0]);
  const verdictText = (q: FloorPick, v: Verdict) => {
    if (!v.said) return t("history.arcade.lg.slow", { way: optionName(q.option) });
    if (v.ms === null) return t("history.arcade.lg.guess", { way: optionName(q.option) });
    if (v.said === q.option) return t("history.arcade.lg.ok", { way: optionName(q.option), ms: v.ms });
    return t("history.arcade.tr.wrong", { way: optionName(q.option), said: optionName(v.said) });
  };

  const style = { "--tile": look.color } as React.CSSProperties;
  if (!started) {
    return (
      <StartCard style={style} how={t(`history.arcade.${p}.how`)} best={best} total={FLOOR_ROUND} onPlay={() => { setStarted(true); begin(null); setBefore(best); }} />
    );
  }
  if (over) {
    return (
      <EndCard
        style={style}
        results={hits}
        rank={t(score >= 8 ? "history.arcade.lc.rank.top" : score >= 5 ? "history.arcade.lc.rank.good" : "history.arcade.lg.rank.low")}
        detail={avg !== null && <p className="mt-1 text-sm text-muted">{t("history.arcade.tr.avg", { ms: avg })}</p>}
        best={Math.max(best, score)}
        before={before}
        onAgain={restart}
        onShare={share}
      >
        {results.map(({ pick: q, verdict: v }, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span>{name(q.who)} · {optionName(q.option)}</span>
            <span className={`tabular-nums font-semibold ${won(q, v) ? "text-success" : "text-danger"}`}>{won(q, v) ? `${v.ms} ms` : t("history.arcade.tr.r.miss")}</span>
          </li>
        ))}
      </EndCard>
    );
  }

  const last = phase === "done" ? results.at(-1) : undefined;
  const label = phase === "loading" ? t("history.arcade.react.loading") : pick ? name(pick.who) : "";
  return (
    <GameStage style={style} ratio={W / H} bar={
      <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-meta font-semibold text-muted">{t("history.arcade.fq.progress", { n: Math.min(Math.max(1, asked), FLOOR_ROUND), total: FLOOR_ROUND })}</p>
          <Pips results={hits} total={FLOOR_ROUND} />
        </div>
    }>
      <div data-phase={phase} tabIndex={-1} className="arcade-stage-screen outline-none relative block w-full select-none overflow-hidden rounded border border-white/15 bg-(--inset)">
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" aria-label={t(`history.arcade.${p}.press`)} role="img" />
        <span className="pointer-events-none absolute left-3 top-2 text-sm font-bold text-white/80">{label}</span>
      </div>
      {phase !== "done" && (
        <div className={`grid gap-2 ${options.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
          {options.map((o) => (
            <button key={o} type="button" className="btn btn-md btn-outline touch-manipulation select-none" onPointerDown={(e) => answer(e.timeStamp, o)} onKeyDown={(e) => e.key === " " && answer(e.timeStamp, o)} onClick={(e) => e.detail === 0 && answer(e.timeStamp, o)}>
              <Icon name={ICON[o]} /> {optionName(o)}
            </button>
          ))}
        </div>
      )}
      {phase !== "done" && <p className="text-meta text-muted">{t(`history.arcade.${p}.hint`)}</p>}
      {last && (
        <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
          <p id={SAID} className="text-sm font-semibold">{verdictText(last.pick, last.verdict)}</p>
          <GoButton onGo={() => (results.length >= FLOOR_ROUND ? setOver(true) : begin(last.pick))} stage describedBy={SAID} className="btn btn-md btn-inverse">
            {t(results.length >= FLOOR_ROUND ? "history.arcade.sets.results" : "history.arcade.hl.next")}
          </GoButton>
        </Reveal>
      )}
      {/* Under the result (as the replay quizzes since round 1347): above it, it pushed Next off a laptop's screen. */}
      <DetailSwitch />
      {padOn && <p className="text-meta text-muted">{t(`history.arcade.${p}.pad`)} {t("history.arcade.pad.start")}</p>}
      <p className="text-meta text-muted">{t(`history.arcade.${p}.note`)} {t("history.arcade.ultIntangible")}</p>
    </GameStage>
  );
}
