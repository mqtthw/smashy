"use client";
// The Ultimate tech trainers (round 1385; lib/techUlt.ts has the rules, lib/tech.data.ts the numbers from the game's
// files). A fighter tumbles down at their own top fall speed and lands on a frame you can't count ahead.
//  - mode "tech": press shield (any key, the picture, a controller button) in the window before landing to tech; an
//    arrow key (or the stick) as the press rolls that way. Only the first press counts. A strip under the floor shows
//    the frames before landing, the window, and where you pressed. Half speed as the parry trainer has it.
//  - mode "read": the fighter techs in place, rolls left or right, or misses; name it as fast as you can after it lands
//    (arrow keys, the stick, or the buttons). The time is from the landing frame to the answer.
// Drawn from the game: the outlines are traced from Ultimate's own models and animations (tools/ultimate-files), the
// tumble, the tech in place, both rolls, the missed tech's bounce and lying there, at the game's 60 frames a second.
import Icon from "@/components/ui/Icon";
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
import { PAD_PUSH } from "@/lib/gamepad";
import { useT } from "@/lib/i18n/client";
import { figuresReady, loadOutlines, loopFrame, paintFigure, type Outlines } from "@/lib/outlines";
import { ultScale } from "@/lib/ultScale.data";
import { intangibleTint, partnerTint } from "@/lib/ultIntangible";
import { TECH_CAST, TECH_WINDOW } from "@/lib/tech.data";
import { TECH_ROUND, frameAt, judgeTech, nextFall, wayState, type TechFall, type TechResult, type TechWay, type TechWho } from "@/lib/techUlt";
import { drawMoveFx, loadMoveFx, type MoveFx } from "@/lib/ultEffects";
import { useStoredState } from "@/lib/useStoredState";
import { sharpen } from "@/lib/sharpCanvas";

const W = 480;
const H = 300;
const FLOOR = H - 64;
const PLAIN = "#e8ecff";
const GOOD = "#ffd166";
const BAD = "#ff5a4f";
/** From the fighter showing to the fall starting. */
const READY_MS = 900;

type Mode = "tech" | "read";
type Phase = "loading" | "ready" | "fall" | "after" | "done";
/** The tech trainer's verdict, or read the tech's: the answer (null: none), how long after landing (ms, real time). */
type Verdict = { result: TechResult; gap: number | null; press: number | null; way: TechWay; said: TechWay | null; ms: number | null };
type Live = { phase: Phase; shownAt: number | null; startAt: number | null; pressAt: number | null; pressWay: TechWay; answerAt: number | null; said: TechWay | null; verdict: Verdict | null; doneAt: number | null };
const fresh = (): Live => ({ phase: "loading", shownAt: null, startAt: null, pressAt: null, pressWay: "in", answerAt: null, said: null, verdict: null, doneAt: null });
const since = (ms: number, frames: number) => Math.min(frames, drawFrameAt(ms) + 1);
const KEYS: Record<string, TechWay> = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowDown: "in", s: "in", S: "in", ArrowUp: "miss", w: "miss", W: "miss" };

/** Whether the tech trainer's press techs (known as soon as it's made: on the landing frame the verdict waits for the
 *  frame to end, so a press on it still counts). */
const teched = (fall: TechFall, s: Live) => s.startAt !== null && s.pressAt !== null && judgeTech(fall.land, frameAt(s.pressAt - s.startAt)).result === "tech";

/** Whether a fall came off the floor well: a tech, or (read the tech) the right answer. */
const won = (mode: Mode, v: Verdict) => (mode === "tech" ? v.result === "tech" : v.said === v.way && v.ms !== null);

// Round 1431: the game's own tech flash (sys_passive, drawn by tools/ultimate-files/movefx.py common) when a fighter
// techs in place or rolls, from the landing frame (the effect's name gives the state; the frame in it the game starts
// it on isn't read). Round 1432: a missed tech plays sys_nopassive, the red crown splash: a ring lying on the floor,
// which our level side view sees edge-on (the game's camera looks down a little). Round 1446: with its dust
// (sys_down_smoke, the bounce's DOWN_EFFECT), two puffs that roll out left and right along the floor (its emitters
// smoke1_L/_R sit on a flat circle half a turn apart); anything below the floor line is cut, as the stage hides it.
let techFx: MoveFx | null = null;
let missFx: MoveFx | null = null;
let techFxAsked = false;
const needLandFx = () => {
  if (techFxAsked) return;
  techFxAsked = true;
  loadMoveFx("common", "tech").then((f) => (techFx = f));
  loadMoveFx("common", "notech").then((f) => (missFx = f));
};

// Round 1510 (Matthew: "make the stage and scale of the characters accurate"): one zoom for every fighter, so they're
// as big as each other as in the game, each drawn at the game's own size for it (fighter_param.prc scale,
// lib/ultScale.data.ts); the zoom is the most that fits the widest fighter's rolls at its size.
const K = Math.min(3.6, ...Object.entries(TECH_CAST).map(([who, c]) => (W - 40) / ((c.front + c.back) * ultScale(who) + 10)));

function draw(ctx: CanvasRenderingContext2D, mode: Mode, fall: TechFall, file: Outlines | null, s: Live, now: number, color: string) {
  const c = TECH_CAST[fall.who];
  const k = K;
  const size = ultScale(fall.who);
  const x = W / 2;
  sharpen(ctx, W, H);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "rgba(190,200,255,0.5)";
  ctx.fillRect(24, FLOOR, W - 48, 3);
  const landAt = s.startAt === null ? null : s.startAt + ((fall.land - 1) * 1000) / 60;
  let state = "Fall";
  let frame = loopFrame(file, "Fall");
  let height = c.fall * (fall.land - 1);
  let tint = PLAIN;
  if (landAt !== null && s.startAt !== null) {
    if (now < landAt) height = c.fall * ((landAt - now) * 60) / 1000;
    else {
      height = 0;
      // How they come off the floor: the read's own way, or the tech trainer's press (a bounce without a tech).
      const v = s.verdict;
      const way = mode === "read" ? fall.way : teched(fall, s) ? s.pressWay : "miss";
      state = wayState(way, fall.flip);
      const n = c.frames[state];
      const t = now - landAt;
      frame = since(t, n);
      if (state === "Bounce" && t > (n * 1000) / 60) [state, frame] = ["Lie", loopFrame(file, "Lie")];
      if (mode === "tech" && v) tint = v.result === "tech" ? GOOD : BAD;
      if (mode === "read" && v && s.said) tint = won(mode, v) ? GOOD : BAD;
    }
  }
  const top = FLOOR - height * k;
  if (top > -120) {
    ctx.save();
    ctx.translate(x, top);
    if (fall.flip) ctx.scale(-1, 1);
    paintFigure(ctx, file, `ult-tech:${fall.who}`, state, Math.max(1, frame), (k * size) / (file?.unit ?? 4), tint, tint, intangibleTint(fall.who, state, Math.max(1, frame)), partnerTint(fall.who, state, Math.max(1, frame)));
    if (landAt !== null && now >= landAt) {
      const f = Math.floor(((now - landAt) * 60) / 1000) + 1;
      drawMoveFx(ctx, state === "Bounce" || state === "Lie" ? missFx : techFx, f, 0, 0, k * size);
    }
    ctx.restore();
  }
  if (mode !== "tech") return;
  // The frames up to landing, and one after: the window is the last TECH_WINDOW up to and including the landing frame.
  const cells = 17;
  const cw = 24;
  const first = fall.land - 15;
  const x0 = (W - cells * cw) / 2;
  const y0 = H - 40;
  for (let i = 0; i < cells; i++) {
    const f = first + i;
    const inWindow = f <= fall.land && fall.land - f < TECH_WINDOW;
    ctx.fillStyle = f === fall.land ? "#ffffff" : inWindow ? color : "rgba(255,255,255,0.14)";
    ctx.fillRect(x0 + i * cw + 1, y0, cw - 2, 14);
  }
  const v = s.verdict;
  if (v && v.press !== null) {
    const at = Math.max(-0.5, Math.min(cells - 0.5, v.press - first));
    ctx.fillStyle = v.result === "tech" ? GOOD : BAD;
    ctx.beginPath();
    ctx.moveTo(x0 + (at + 0.5) * cw, y0 + 17);
    ctx.lineTo(x0 + (at + 0.5) * cw - 6, y0 + 27);
    ctx.lineTo(x0 + (at + 0.5) * cw + 6, y0 + 27);
    ctx.fill();
  }
}

export default function UltTech({ mode }: { mode: Mode }) {
  const t = useT();
  const look = mode === "tech" ? GAME_LOOK.utech : GAME_LOOK.techread;
  const p = mode === "tech" ? "ut" : "tr";
  const [started, setStarted] = useState(false);
  const [fall, setFall] = useState<TechFall | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [asked, setAsked] = useState(0);
  const [results, setResults] = useState<{ fall: TechFall; verdict: Verdict }[]>([]);
  const [over, setOver] = useState(false);
  const [before, setBefore] = useState(0); // the best when this round began (round 1625: "New best!")
  const [halfStored, setHalfStored] = useStoredState("arcade.utech.half", "");
  const half = halfStored === "1";
  const rate = useRef(1);
  useEffect(() => {
    rate.current = half && mode === "tech" ? 0.5 : 1;
  }, [half, mode]);
  const [bestStored, setBest] = useStoredState(mode === "tech" ? "arcade.utech.best" : "arcade.techread.best", "0");
  const best = Number(bestStored) || 0;
  // Read through a ref (round 1625): saving a new best must not run the last try's effect again, which dealt an 11th try.
  const bestNow = useRef(best);
  useEffect(() => {
    bestNow.current = best;
  });
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<Live>(fresh());
  // The fall already judged. Next keeps a page you leave and runs its effects again when you come back, which played the
  // fall again and added an 11th try.
  const judged = useRef<TechFall | null>(null);
  // A try judged at half speed: the round keeps no best score, even switched back before its last try.
  const slowRun = useRef(false);
  const hits = useMemo(() => results.map((r) => won(mode, r.verdict)), [results, mode]);
  const score = hits.filter(Boolean).length;
  const reads = results.filter((r) => won(mode, r.verdict)).map((r) => r.verdict.ms!);
  const avg = reads.length ? Math.round(reads.reduce((a, b) => a + b, 0) / reads.length) : null;

  const begin = useCallback((last: TechFall | null) => {
    setFall(nextFall(Math.random, last ?? undefined));
    setAsked((n) => (last ? n + 1 : 1));
    setPhase("loading");
  }, []);

  const record = useCallback((f: TechFall, verdict: Verdict) => {
    judged.current = f;
    if (rate.current !== 1) slowRun.current = true;
    const counts = !slowRun.current;
    setResults((list) => {
      const next = [...list, { fall: f, verdict }];
      const got = next.filter((x) => won(mode, x.verdict)).length;
      if (next.length >= TECH_ROUND && counts && got > bestNow.current) setBest(String(got));
      return next;
    });
  }, [mode, setBest]);

  /** A press: the tech trainer's shield press (with the way to roll), or read the tech's answer. */
  const press = useCallback((at: number, way: TechWay) => {
    const s = live.current;
    const now = at * rate.current;
    if (mode === "tech") {
      // Until the landing frame ends (a press after that is too late and isn't kept).
      if (s.pressAt !== null || s.verdict || (s.phase !== "fall" && s.phase !== "after")) return;
      s.pressAt = now;
      s.pressWay = way === "left" || way === "right" ? way : "in";
    } else {
      if ((s.phase !== "fall" && s.phase !== "after") || s.said) return;
      s.said = way;
      s.answerAt = now;
    }
  }, [mode]);

  useEffect(() => {
    needLandFx();
    if (!fall) return;
    if (judged.current === fall) {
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
    loadOutlines(fall.who, "ultimate/tech").then((o) => {
      if (on) {
        file = o;
        loaded = true;
        loadedAt = performance.now();
      }
    });
    const c = TECH_CAST[fall.who];
    const tick = (real: number) => {
      if (!on) return;
      const now = real * rate.current;
      const s = live.current;
      if (s.phase === "loading" && loaded && figuresReady([file], performance.now() - loadedAt)) {
        s.phase = "ready";
        s.shownAt = now;
        setPhase("ready");
      }
      if (s.phase === "ready" && s.shownAt !== null && now - s.shownAt >= READY_MS * rate.current) {
        s.phase = "fall";
        s.startAt = now;
        setPhase("fall");
      }
      if (s.startAt !== null && (s.phase === "fall" || s.phase === "after")) {
        const landAt = s.startAt + ((fall.land - 1) * 1000) / 60;
        // Judged when the landing frame ends, so a press on it counts.
        if (mode === "tech" && !s.verdict && now >= landAt + 1000 / 60) {
          const pf = s.pressAt === null ? null : frameAt(s.pressAt - s.startAt);
          const { result, gap } = judgeTech(fall.land, pf);
          s.verdict = { result, gap, press: pf, way: s.pressWay, said: null, ms: null };
          record(fall, s.verdict);
        }
        if (mode === "read" && s.said && !s.verdict) {
          const early = s.answerAt! < landAt;
          s.verdict = { result: "none", gap: null, press: null, way: fall.way, said: s.said, ms: early ? null : Math.round((s.answerAt! - landAt) / rate.current) };
          record(fall, s.verdict);
        }
        if (s.phase === "fall" && now >= landAt) {
          s.phase = "after";
          setPhase("after");
        }
        // The animation off the floor, plus half a second; read the tech waits that long for an answer.
        const state = wayState(mode === "read" ? fall.way : teched(fall, s) ? s.pressWay : "miss", fall.flip);
        const end = landAt + ((c.frames[state] + 30) * 1000) / 60;
        if (s.phase === "after" && now >= end) {
          if (!s.verdict) {
            s.verdict = { result: "none", gap: null, press: null, way: fall.way, said: null, ms: null };
            record(fall, s.verdict);
          }
          s.phase = "done";
          setPhase("done");
        }
      }
      const ctx = canvas.current?.getContext("2d");
      if (ctx && loaded) draw(ctx, mode, fall, file, s, now, look.color);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      on = false;
      cancelAnimationFrame(raf);
    };
  }, [fall, mode, record, look.color]);

  useEffect(() => {
    if (!started || over) return;
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat || e.key === "Tab" || e.key === "Enter" || e.metaKey || e.ctrlKey || e.altKey) return;
      const way = KEYS[e.key];
      if (mode === "read" && !way) return;
      // With the result up, Space is for Next (or a switch).
      if (live.current.phase === "done" && !way) return;
      e.preventDefault();
      press(e.timeStamp, way ?? "in");
    };
    window.addEventListener("keydown", onDown);
    return () => window.removeEventListener("keydown", onDown);
  }, [started, over, mode, press]);

  const padOn = usePad((now, was, at) => {
    const side = (q: typeof now): TechWay | null => (q.x >= PAD_PUSH ? "right" : q.x <= -PAD_PUSH ? "left" : q.y <= -PAD_PUSH ? "in" : q.y >= PAD_PUSH ? "miss" : null);
    if (mode === "tech") {
      if ((now.a || now.other) && !(was.a || was.other)) press(at, side(now) ?? "in");
    } else {
      const s = side(now);
      if (s && s !== side(was)) press(at, s);
    }
  });

  useBackFromAway(() => {
    const s = live.current;
    if (!fall || (s.phase !== "ready" && s.phase !== "fall" && s.phase !== "after") || s.pressAt !== null || s.said || s.verdict) return;
    setFall(nextFall(Math.random, fall));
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
      await navigator.clipboard.writeText(`${t(look.title)} ${score}/${results.length}\n${hits.map((a) => (a ? "🟩" : "🟥")).join("")}\nhttps://smashy.gg/arcade/${mode === "tech" ? "tech" : "tech-read"}`);
      showToast(t("ui.copied"));
    } catch {
      showToast(t("ui.shareFailed"));
    }
  };
  const name = (w: TechWho) => characterName("ultimate", w) ?? w;
  const wayName = (w: TechWay) => t(`history.arcade.tr.${w}`);
  const verdictText = (f: TechFall, v: Verdict) => {
    if (mode === "tech") {
      if (v.result === "tech") return v.gap === 0 ? t("history.arcade.ut.techOn", { w: TECH_WINDOW }) : t("history.arcade.ut.tech", { n: v.gap ?? 0, w: TECH_WINDOW });
      if (v.result === "early") return t("history.arcade.ut.early", { n: v.gap ?? 0, w: TECH_WINDOW });
      return t("history.arcade.ut.none", { land: f.land });
    }
    if (!v.said) return t("history.arcade.tr.slow", { way: wayName(v.way) });
    if (v.ms === null) return t("history.arcade.tr.guess", { way: wayName(v.way) });
    if (v.said === v.way) return t("history.arcade.tr.ok", { way: wayName(v.way), ms: v.ms });
    return t("history.arcade.tr.wrong", { way: wayName(v.way), said: wayName(v.said) });
  };
  const resultName = (v: Verdict) => (mode === "tech" ? t(`history.arcade.ut.r.${v.result}`) : won(mode, v) ? `${v.ms} ms` : t("history.arcade.tr.r.miss"));

  const style = { "--tile": look.color } as React.CSSProperties;
  const speed = (locked: boolean) =>
    mode === "tech" && (
      <button type="button" className="arcade-toggle" aria-pressed={half} disabled={locked} onClick={() => setHalfStored(half ? "" : "1")} title={t("history.arcade.tech.half")}>
        <span aria-hidden="true" className="arcade-toggle-dot" />
        {t("history.arcade.tech.halfShort")}
      </button>
    );
  const practice = (
    <>
      {speed(false)}
      {half && mode === "tech" && <p className="basis-full text-meta text-muted">{t("history.arcade.tech.half")}</p>}
    </>
  );
  if (!started) {
    return (
      <StartCard style={style} how={t(`history.arcade.${p}.how`, { n: TECH_WINDOW })} best={best} total={TECH_ROUND} onPlay={() => { setStarted(true); begin(null); setBefore(best); }}>
        {practice}
      </StartCard>
    );
  }
  if (over) {
    return (
      <EndCard
        style={style}
        results={hits}
        rank={t(score >= 8 ? "history.arcade.lc.rank.top" : score >= 5 ? "history.arcade.lc.rank.good" : `history.arcade.${p}.rank.low`)}
        detail={mode === "read" && avg !== null && <p className="mt-1 text-sm text-muted">{t("history.arcade.tr.avg", { ms: avg })}</p>}
        best={best}
        before={before}
        onAgain={restart}
        onShare={share}
        actions={practice}
      >
        {results.map(({ fall: f, verdict: v }, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span>{name(f.who)}{mode === "read" ? ` · ${wayName(f.way)}` : ""}</span>
            <span className={`tabular-nums font-semibold ${won(mode, v) ? "text-success" : "text-danger"}`}>{resultName(v)}</span>
          </li>
        ))}
      </EndCard>
    );
  }

  const last = phase === "done" ? results.at(-1) : undefined;
  const label = phase === "loading" ? t("history.arcade.react.loading") : fall ? (mode === "tech" ? t("history.arcade.ut.label", { who: name(fall.who), land: fall.land }) : name(fall.who)) : "";
  return (
    <GameStage style={style} ratio={W / H} bar={
      <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-meta font-semibold text-muted">{t("history.arcade.fq.progress", { n: Math.min(Math.max(1, asked), TECH_ROUND), total: TECH_ROUND })}</p>
          <div className="flex items-center gap-2">
            {speed(phase === "fall" || phase === "after")}
            <Pips results={hits} total={TECH_ROUND} />
          </div>
        </div>
    }>
      <button
        type="button"
        onPointerDown={(e) => mode === "tech" && press(e.timeStamp, "in")}
        onMouseDown={(e) => e.preventDefault()} // the focus stays on Next
        onKeyDown={(e) => (e.key === " " || e.key === "Enter") && e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
        aria-disabled={phase === "done" || phase === "loading"}
        tabIndex={mode === "read" ? -1 : 0}
        aria-label={t(`history.arcade.${p}.press`)}
        data-phase={phase}
        className="arcade-stage-screen relative block w-full touch-none select-none overflow-hidden rounded border border-white/15 bg-(--inset) aria-disabled:cursor-default"
      >
        <canvas ref={canvas} width={W} height={H} className="block h-auto w-full" />
        <span className="pointer-events-none absolute left-3 top-2 text-sm font-bold text-white/80">{label}</span>
        {phase === "ready" && <span className="pointer-events-none absolute inset-x-3 top-10 text-center text-sm font-bold text-white">{t(mode === "tech" ? "history.arcade.ut.hint" : "history.arcade.ut.ready")}</span>}
      </button>
      {mode === "read" && phase !== "done" && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(["left", "in", "right", "miss"] as const).map((w) => (
            <button key={w} type="button" className="btn btn-md btn-outline touch-manipulation select-none" onPointerDown={(e) => press(e.timeStamp, w)} onKeyDown={(e) => e.key === " " && press(e.timeStamp, w)} onClick={(e) => e.detail === 0 && press(e.timeStamp, w)}>
              <span aria-hidden="true">{w === "left" ? <Icon name="arrowLeft" /> : w === "right" ? <Icon name="arrowRight" /> : w === "in" ? <Icon name="arrowDown" /> : <Icon name="arrowUp" />}</span> {wayName(w)}
            </button>
          ))}
        </div>
      )}
      {phase !== "done" && <p className="text-meta text-muted">{t(`history.arcade.${p}.hint`)}</p>}
      {last && (
        <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
          <p id={SAID} className="text-sm font-semibold">{verdictText(last.fall, last.verdict)}</p>
          <GoButton onGo={() => (results.length >= TECH_ROUND ? setOver(true) : begin(last.fall))} stage describedBy={SAID} className="btn btn-md btn-inverse">
            {t(results.length >= TECH_ROUND ? "history.arcade.sets.results" : "history.arcade.hl.next")}
          </GoButton>
        </Reveal>
      )}
      {half && mode === "tech" && <p className="text-meta text-muted">{t("history.arcade.tech.half")}</p>}
      {/* Under the result (as the replay quizzes since round 1347): above it, it pushed Next off a laptop's screen. */}
      <DetailSwitch />
      {padOn && <p className="text-meta text-muted">{t(`history.arcade.${p}.pad`)} {t("history.arcade.pad.start")}</p>}
      <p className="text-meta text-muted">{t(`history.arcade.${p}.note`, { n: TECH_WINDOW })} {t("history.arcade.ultIntangible")}</p>
    </GameStage>
  );
}
