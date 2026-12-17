// Stage quiz (docs/arcade-games-plan.md game 8): questions about Melee's six legal stages, every answer read from the
// game (NTSC 1.02) and never Smashy's opinion:
// - slice: a small piece of a stage as the game draws it (lib/stageArt.data.ts); which stage is it?
// - higher: two platforms on different stages; which is higher above its stage's floor? (lib/stageShapes.data.ts,
//   the platforms' collision lines)
// - wider: two stages; which has its ledges further apart? (the same shapes' ledge points)
// Pairs closer than MIN_GAP game units aren't asked: the difference has to be something a player could notice.
// Fountain of Dreams' side platforms move and are left out of `higher` (stageShapes has them out too).
//
// Pure: which questions and their answers.

import { STAGE_SHAPES } from "@/lib/stageShapes.data";

export const QUIZ_STAGES = ["battlefield", "fd", "yoshis", "dreamland", "fountain", "stadium"] as const;
export type QuizStage = (typeof QUIZ_STAGES)[number];
/** The names the community and the game use (the same in every language). */
export const STAGE_NAMES: Record<QuizStage, string> = {
  battlefield: "Battlefield",
  fd: "Final Destination",
  yoshis: "Yoshi's Story",
  dreamland: "Dream Land",
  fountain: "Fountain of Dreams",
  stadium: "Pokémon Stadium",
};
export const STAGE_ROUND = 10;
/** Game units: pairs closer than this aren't asked. */
export const MIN_GAP = 2;
/** A slice's size in game units (width; the height is 0.6 of it). */
export const SLICE_W = 56;

export type Platform = { stage: QuizStage; which: "top" | "side" | "left" | "right"; y: number; line: [number, number][] };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Every platform you can stand on, by stage: the highest is the top one when there are three; side ones that aren't level are told apart. */
export function quizPlatforms(): Platform[] {
  const out: Platform[] = [];
  for (const stage of QUIZ_STAGES) {
    const plats = STAGE_SHAPES[stage]?.platforms ?? [];
    if (!plats.length) continue;
    const y = (p: [number, number][]) => Math.max(...p.map(([, py]) => py));
    const mid = (p: [number, number][]) => (p[0][0] + p.at(-1)![0]) / 2;
    const sorted = [...plats].sort((a, b) => y(b) - y(a));
    let sides = plats;
    if (plats.length === 3) {
      out.push({ stage, which: "top", y: r2(y(sorted[0])), line: sorted[0] });
      sides = plats.filter((p) => p !== sorted[0]);
    }
    const level = sides.every((p) => Math.abs(y(p) - y(sides[0])) < 0.05);
    if (level) out.push({ stage, which: "side", y: r2(y(sides[0])), line: sides[0] });
    else for (const p of sides) out.push({ stage, which: mid(p) < 0 ? "left" : "right", y: r2(y(p)), line: p });
  }
  return out;
}

/** Ledge to ledge, game units. */
export function stageWidth(stage: QuizStage): number {
  const xs = (STAGE_SHAPES[stage]?.ledges ?? []).map(([x]) => x);
  return r2(Math.max(...xs) - Math.min(...xs));
}

export type StageQuestion =
  | { kind: "slice"; stage: QuizStage; cx: number; cy: number; options: QuizStage[] }
  | { kind: "higher"; a: Platform; b: Platform; answer: "a" | "b" }
  | { kind: "wider"; a: QuizStage; b: QuizStage; answer: "a" | "b" };

const pick = <T,>(list: readonly T[], rand: () => number): T => list[Math.floor(rand() * list.length)];
function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A slice of `stage`: its middle somewhere over the stage between the ledges, around the floor, so the stage is in it. */
export function newSlice(rand: () => number, stage: QuizStage): StageQuestion {
  const half = stageWidth(stage) / 2;
  const cx = r2((rand() * 2 - 1) * Math.max(0, half - SLICE_W / 4));
  const cy = r2(-12 + rand() * 26);
  const options = shuffled([stage, ...shuffled(QUIZ_STAGES.filter((s) => s !== stage), rand).slice(0, 3)], rand);
  return { kind: "slice", stage, cx, cy, options };
}

/** What a question asks, to keep one round from asking it twice (a slice of a stage counts once, wherever it is cut). */
export function stageQuestionKey(q: StageQuestion): string {
  if (q.kind === "slice") return `slice:${q.stage}`;
  if (q.kind === "wider") return `wider:${[q.a, q.b].sort().join("|")}`;
  return `higher:${[q.a, q.b].map((p) => `${p.stage}.${p.which}`).sort().join("|")}`;
}

/** One question: about half are slices, the rest platform heights and stage widths. Not the same kind of pair twice running. */
export function newStageQuestion(rand: () => number, last?: StageQuestion | null): StageQuestion {
  const roll = rand();
  if (roll < 0.5) {
    const not = last?.kind === "slice" ? last.stage : null;
    return newSlice(rand, pick(QUIZ_STAGES.filter((s) => s !== not), rand));
  }
  if (roll < 0.8) {
    const plats = quizPlatforms();
    const pairs: [Platform, Platform][] = [];
    for (const a of plats) for (const b of plats) if (a.stage < b.stage && Math.abs(a.y - b.y) >= MIN_GAP) pairs.push([a, b]);
    const [a, b] = shuffled(pick(pairs, rand), rand);
    return { kind: "higher", a, b, answer: a.y > b.y ? "a" : "b" };
  }
  const pairs: [QuizStage, QuizStage][] = [];
  for (const a of QUIZ_STAGES) for (const b of QUIZ_STAGES) if (a < b && Math.abs(stageWidth(a) - stageWidth(b)) >= MIN_GAP) pairs.push([a, b]);
  const [a, b] = shuffled(pick(pairs, rand), rand);
  return { kind: "wider", a, b, answer: stageWidth(a) > stageWidth(b) ? "a" : "b" };
}
