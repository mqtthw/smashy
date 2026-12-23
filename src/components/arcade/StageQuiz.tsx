"use client";
// Stage quiz (the Arcade, lib/stageQuiz.ts has the questions): name the stage from a slice of it as the game draws it,
// which platform is higher, which stage is wider. The slice is a close-up of the stage's own picture
// (lib/stageArt.data.ts, rendered from the game; the outline from its collision where the picture isn't there, as in
// the public copy); once answered it zooms out to the whole stage with the slice marked. The heights and widths are
// shown on the stages' collision outlines, both at the same scale.
import Icon from "@/components/ui/Icon";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { challengeCode, newSeed, readChallenge, seededStream } from "@/lib/arcadeChallenge";
import { GAME_LOOK } from "@/components/arcade/ArcadeArt";
import { AnswerKeys, Confetti, KeyNum, Pips, Reveal, Missed, type MissedItem } from "@/components/arcade/ArcadeBits";
import { Land, NextGame, shareResult } from "@/components/arcade/play";
import { setsRank, setsShare, type SetsRank } from "@/lib/arcade";
import type { MessageKey } from "@/lib/i18n/base";
import { hitSpark } from "@/lib/hitSpark";
import { useT } from "@/lib/i18n/client";
import { drawStage, drawStageArt, onStageArt } from "@/lib/stageDraw";
import { STAGE_ROUND, SLICE_W, STAGE_NAMES, newStageQuestion, stageQuestionKey, stageWidth, type Platform, type QuizStage, type StageQuestion } from "@/lib/stageQuiz";
import { REDRAWS, askedBefore } from "@/lib/frameGames";
import { STAGE_SHAPES } from "@/lib/stageShapes.data";
import { useStoredState } from "@/lib/useStoredState";
import { sharpen } from "@/lib/sharpCanvas";

const RANK: Record<SetsRank, MessageKey> = { perfect: "history.arcade.fq.rank.perfect", top8: "history.arcade.sets.rank.top8", pools: "history.arcade.sets.rank.pools", out: "history.arcade.sets.rank.out" };
const GOLD = "#ffd447";
const W = 400;
const H = 240;
const px = (n: number) => n;

/** The slice (close up), or once answered the whole stage with the slice marked. */
function Slice({ q, whole }: { q: Extract<StageQuestion, { kind: "slice" }>; whole: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => {
      const ctx = canvas.current?.getContext("2d");
      if (!ctx) return;
      const k = whole ? W / (stageWidth(q.stage) + 70) : W / SLICE_W;
      const [cx, cy] = whole ? [0, 15] : [q.cx, q.cy];
      const sx = (x: number) => W / 2 + (x - cx) * k;
      const sy = (y: number) => H / 2 - (y - cy) * k;
      sharpen(ctx, W, H);
      ctx.fillStyle = "#0a0c1e";
      ctx.fillRect(0, 0, W, H);
      if (!drawStageArt(ctx, q.stage, sx, sy, undefined, undefined, undefined, null, true)) {
        const shape = STAGE_SHAPES[q.stage];
        if (shape) drawStage(ctx, shape, sx, sy, px);
      }
      if (whole) {
        const sw = SLICE_W * k;
        const sh = SLICE_W * 0.6 * k;
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 3;
        ctx.strokeRect(sx(q.cx) - sw / 2, sy(q.cy) - sh / 2, sw, sh);
      }
    };
    draw();
    return onStageArt(draw);
  }, [q, whole]);
  return <canvas ref={canvas} width={W} height={H} className="arcade-pop mx-auto block h-auto w-full max-w-xl rounded border border-white/15" />;
}

/** Two stages' outlines at the same scale, the platform (or the ledges) asked about in gold with its number. */
function Compare({ q, label }: { q: Exclude<StageQuestion, { kind: "slice" }>; label: (n: number) => string }) {
  const sides = q.kind === "higher" ? [q.a, q.b] : [q.a, q.b];
  const stages = sides.map((s) => (typeof s === "string" ? s : s.stage)) as QuizStage[];
  const k = (W / 2 - 16) / (Math.max(...stages.map(stageWidth)) + 16);
  return (
    <div className="arcade-pop grid grid-cols-2 gap-2">
      {sides.map((s, i) => (
        <Outline key={i} stage={stages[i]} platform={typeof s === "string" ? null : s} k={k} label={label} />
      ))}
    </div>
  );
}

function Outline({ stage, platform, k, label }: { stage: QuizStage; platform: Platform | null; k: number; label: (n: number) => string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const w = W / 2;
  const h = 150;
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    const shape = STAGE_SHAPES[stage];
    if (!ctx || !shape) return;
    const sx = (x: number) => w / 2 + x * k;
    const sy = (y: number) => h - 38 - y * k;
    sharpen(ctx, w, h);
    ctx.clearRect(0, 0, w, h);
    drawStage(ctx, shape, sx, sy, px);
    ctx.strokeStyle = GOLD;
    ctx.fillStyle = GOLD;
    ctx.lineWidth = 4;
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    if (platform) {
      ctx.beginPath();
      platform.line.forEach(([x, y], i) => (i ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y))));
      ctx.stroke();
      // From the floor up to it, and its height.
      const x = (platform.line[0][0] + platform.line.at(-1)![0]) / 2;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(sx(x), sy(0));
      ctx.lineTo(sx(x), sy(platform.y));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillText(label(platform.y), sx(x), sy(platform.y) - 6);
    } else {
      const xs = shape.ledges.map(([x]) => x);
      const y = Math.max(...shape.ledges.map(([, ly]) => ly));
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx(Math.min(...xs)), sy(y) + 14);
      ctx.lineTo(sx(Math.max(...xs)), sy(y) + 14);
      ctx.stroke();
      ctx.fillText(label(stageWidth(stage)), w / 2, sy(y) + 30);
    }
  }, [stage, platform, k, label, w]);
  return (
    <figure className="flex min-w-0 flex-col gap-1">
      <canvas ref={canvas} width={w} height={h} className="block h-auto w-full rounded bg-[rgb(10_8_40/0.55)]" />
      <figcaption className="text-center text-meta font-semibold">{STAGE_NAMES[stage]}</figcaption>
    </figure>
  );
}

const noChange = () => () => {};

export default function StageQuiz() {
  const t = useT();
  const look = GAME_LOOK.stage;
  const [question, setQuestion] = useState<StageQuestion | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [missed, setMissed] = useState<MissedItem[]>([]); // round 1366
  const [bestStored, setBest] = useStoredState("arcade.stage.best", "0");
  const best = Number(bestStored) || 0;
  const grid = useRef<HTMLDivElement>(null);
  const said = useId();
  const units = (n: number) => t("history.arcade.stage.units", { n });

  // round 1368: challenge a friend, as in the knowledge quizzes (round 1360): every round is dealt from a seed, and a
  // link ("?c=m00-seed-score") deals the same ten with the sender's score to beat. Played once; then rounds are new.
  const search = useSyncExternalStore(noChange, () => window.location.search, () => "");
  const linked = useMemo(() => readChallenge(search, STAGE_ROUND), [search]);
  const [chal, setChal] = useState<"pending" | "playing" | "done">("pending");
  const forced = linked && chal !== "done" ? linked : null;
  const [seed, setSeed] = useState(0);
  const rand = useRef<() => number>(Math.random);
  // Round 1350: nothing asked twice in a round.
  const asked = useRef(new Set<string>());
  const draw = (last?: StageQuestion | null) => {
    let q = newStageQuestion(rand.current, last);
    for (let i = 0; i < REDRAWS && askedBefore(asked.current, stageQuestionKey(q)); i++) q = newStageQuestion(rand.current, last);
    return q;
  };
  const start = () => {
    let use = forced;
    if (forced && chal === "playing") {
      setChal("done");
      use = null;
    } else if (forced) setChal("playing");
    const s = use ? use.seed : newSeed();
    setSeed(s);
    rand.current = seededStream(s);
    asked.current.clear();
    setMissed([]);
    setAnswers([]);
    setPicked(null);
    setQuestion(draw());
  };
  const next = () => {
    setPicked(null);
    setQuestion(answers.length >= STAGE_ROUND ? null : draw(question));
  };

  const style = { "--tile": look.color } as React.CSSProperties;
  if (!question) {
    const over = answers.length >= STAGE_ROUND;
    const score = answers.filter(Boolean).length;
    const rank = setsRank(score, STAGE_ROUND);
    return (
      <div className="arcade-pop arcade-start relative flex flex-col gap-4 p-4 sm:p-5" style={style} role={over ? "status" : undefined}>
        {over && (rank === "perfect" || rank === "top8") && <Confetti />}
        {over ? (
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-5xl font-black italic tabular-nums leading-none"><span className="arcade-bump">{score}</span><span className="text-2xl text-muted">/{STAGE_ROUND}</span></p>
              <p className="mt-1 text-lg font-bold">{t(RANK[rank])}</p>
            </div>
            <Pips results={answers} total={STAGE_ROUND} />
          </div>
        ) : (
          <p className="text-sm">{t("history.arcade.stage.how")}</p>
        )}
        {forced && <p className="text-sm font-semibold">{over ? t(score > forced.score ? "history.arcade.ch.won" : score === forced.score ? "history.arcade.ch.tied" : "history.arcade.ch.lost", { n: forced.score, total: STAGE_ROUND }) : t("history.arcade.ch.intro", { n: forced.score, total: STAGE_ROUND })}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={start} autoFocus={over} className="arcade-promo-btn arcade-start-play">{t(over ? "history.arcade.hl.again" : "history.arcade.play")} <Icon name="arrowRight" /></button>
          {(best > 0 || over) && <span className="arcade-start-best"><Icon name="star" filled /> {t("history.arcade.sets.best", { n: Math.max(best, over ? score : 0), total: STAGE_ROUND })}</span>}
          {over && (
            <button
              type="button"
              onClick={() => shareResult(`${t(look.title)}\n${setsShare(answers)}\nhttps://smashy.gg/arcade/stage`, t("ui.copied"), t("ui.shareFailed"))}
              className="btn btn-md btn-outline"
            >
              {t("history.arcade.share")}
            </button>
          )}
          {over && (
            <button
              type="button"
              onClick={() => {
                const code = challengeCode({ game: "melee", hard: false, hits: false, seed, score });
                void shareResult(`${t("history.arcade.ch.text", { title: t(look.title), n: score, total: STAGE_ROUND })}\nhttps://smashy.gg/arcade/stage?c=${code}`, t("history.arcade.ch.copied"), t("ui.shareFailed"));
              }}
              className="btn btn-md btn-outline"
            >
              {t("history.arcade.ch.send")}
            </button>
          )}
          {over && <NextGame after="/arcade/stage" />}
        </div>
        {over && <Missed items={missed} />}
        <p className="text-meta text-muted">{t("history.arcade.stage.note")}</p>
      </div>
    );
  }

  const q = question;
  const platformName = (p: Platform) => t(`history.arcade.stage.${p.which}`, { stage: STAGE_NAMES[p.stage] });
  let prompt = "";
  let options: { key: string; label: string }[] = [];
  let answer = "";
  let explain = "";
  if (q.kind === "slice") {
    prompt = t("history.arcade.stage.slice.q");
    options = q.options.map((s) => ({ key: s, label: STAGE_NAMES[s] }));
    answer = q.stage;
    explain = t("history.arcade.stage.slice.why", { stage: STAGE_NAMES[q.stage] });
  } else if (q.kind === "higher") {
    prompt = t("history.arcade.stage.higher.q");
    options = [{ key: "a", label: platformName(q.a) }, { key: "b", label: platformName(q.b) }];
    answer = q.answer;
    explain = t("history.arcade.stage.higher.why", { a: platformName(q.a), ya: q.a.y, b: platformName(q.b), yb: q.b.y });
  } else {
    prompt = t("history.arcade.stage.wider.q");
    options = [{ key: "a", label: STAGE_NAMES[q.a] }, { key: "b", label: STAGE_NAMES[q.b] }];
    answer = q.answer;
    explain = t("history.arcade.stage.wider.why", { a: STAGE_NAMES[q.a], wa: stageWidth(q.a), b: STAGE_NAMES[q.b], wb: stageWidth(q.b) });
  }
  const pick = (key: string) => {
    if (picked) return;
    if (key === answer) hitSpark(grid.current?.querySelectorAll("button")[options.findIndex((o) => o.key === key)]);
    const list = [...answers, key === answer];
    setPicked(key);
    setAnswers(list);
    if (key !== answer) setMissed((m) => [...m, { q: prompt, lines: [explain] }]);
    if (list.length >= STAGE_ROUND && list.filter(Boolean).length > best) setBest(String(list.filter(Boolean).length));
  };
  const right = picked === answer;

  return (
    <div className="arcade-quiz flex flex-col gap-4" style={style}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta font-semibold text-muted">{t("history.arcade.fq.progress", { n: answers.length + (picked ? 0 : 1), total: STAGE_ROUND })}</p>
        <Pips results={answers} total={STAGE_ROUND} />
      </div>
      <div key={answers.length - (picked ? 1 : 0)} className="flex flex-col gap-4">
        <Land as="h2" className="arcade-pop text-lg font-bold">{prompt}</Land>
        {q.kind === "slice" && <Slice q={q} whole={picked !== null} />}
        <div ref={grid} className="grid grid-cols-2 gap-2 sm:gap-3">
          {!picked && <AnswerKeys keys={options.map((o) => o.key)} pick={pick} />}
          {options.map((o, i) => {
            const state = !picked ? "" : o.key === answer ? "arcade-right" : o.key === picked ? "arcade-wrong" : "";
            return (
              <button key={o.key} type="button" onClick={() => pick(o.key)} disabled={picked !== null} className={`arcade-side arcade-pop card arcade-answer flex min-h-16 flex-col items-center justify-center gap-1 p-3 text-center sm:min-h-20 ${state}`}>
                <span className="text-base font-black italic leading-tight sm:text-lg">{o.label}</span>
                {!picked && <KeyNum n={i + 1} />}
              </button>
            );
          })}
        </div>
      </div>
      {picked && (
        <Reveal className="arcade-pop flex flex-wrap items-center gap-3" role="status">
          <p id={said} className="text-sm font-semibold">{right ? t("history.arcade.hl.right") : t("history.arcade.sets.wrong")} {explain}</p>
          {q.kind !== "slice" && <div className="basis-full"><Compare q={q} label={units} /></div>}
          <button type="button" onClick={next} autoFocus aria-describedby={said} className="btn btn-md btn-inverse">{t(answers.length >= STAGE_ROUND ? "history.arcade.sets.results" : "history.arcade.hl.next")}</button>
        </Reveal>
      )}
    </div>
  );
}
