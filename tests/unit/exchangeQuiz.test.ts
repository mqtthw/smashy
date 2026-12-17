import { describe, expect, it } from "vitest";
import { AFTER, NEUTRAL, STOP_MAX, STOP_MIN, exchangeQuestions } from "@/lib/exchangeQuiz";
import type { ReplayEvent, Track, Watch } from "@/lib/replayWatch";

const N = 3000;
const track = (port: number, follower = false, stocks?: (i: number) => number): Track => {
  const s = new Uint8Array(N);
  for (let i = 0; i < N; i++) s[i] = stocks ? stocks(i) : 4;
  return { port, follower, name: `P${port}`, present: new Uint8Array(N).fill(1), stocks: s } as unknown as Track;
};
const punish = (attacker: number, start: number, end: number, opening = "neutral-win"): ReplayEvent => ({
  kind: "punish", start, end, attacker, victim: attacker === 1 ? 4 : 1, damage: 20, moves: 2, killed: false, opening, hits: [{ at: start, move: 14 }],
});
const watch = (events: ReplayEvent[], tracks = [track(4), track(1)]): Pick<Watch, "events" | "tracks" | "frames"> => ({ events, tracks, frames: N });
const zero = () => 0;

describe("who won the exchange", () => {
  it("stops a little before a hit won from neutral, after three seconds of neutral", () => {
    const [q] = exchangeQuestions(watch([punish(4, 1000, 1100)]), zero);
    expect(q.winner).toBe(4);
    expect(q.ports).toEqual([1, 4]);
    expect(q.hitAt).toBe(1000);
    expect(q.stop).toBe(1000 - STOP_MIN);
    expect(q.from).toBe(q.stop - NEUTRAL);
    expect(q.to).toBe(1000 + AFTER);
    const [r] = exchangeQuestions(watch([punish(4, 1000, 1100)]), () => 0.999);
    expect(r.stop).toBe(1000 - STOP_MAX);
  });

  it("only asks about clean neutral", () => {
    const events = [
      punish(1, 500, 560, "trade"),
      punish(1, 1050, 1100, "counter-attack"),
      punish(4, 1200, 1250), // the punish at 1050-1100 is in its neutral
      { kind: "stock", at: 1700, port: 1 } as ReplayEvent,
      punish(4, 1800, 1850), // a stock lost in its neutral
      punish(4, 100, 150), // too early for three seconds of neutral
    ];
    expect(exchangeQuestions(watch(events), zero)).toEqual([]);
  });

  it("leaves out a stretch where a stock changes or someone is out", () => {
    expect(exchangeQuestions(watch([punish(4, 1000, 1100)], [track(4), track(1, false, (i) => (i < 900 ? 4 : 3))]), zero)).toEqual([]);
    const gone = track(1);
    gone.present[850] = 0;
    gone.present.fill(0, 0, 850);
    expect(exchangeQuestions(watch([punish(4, 1000, 1100)], [track(4), gone]), zero)).toEqual([]);
  });

  it("only plays one-on-one games, at most `most`, in game order", () => {
    const many = [600, 1000, 1400, 1800, 2200].map((at) => punish(at % 800 === 600 ? 1 : 4, at, at + 40));
    const qs = exchangeQuestions(watch(many), Math.random, 3);
    expect(qs).toHaveLength(3);
    expect(qs.map((q) => q.from)).toEqual([...qs.map((q) => q.from)].sort((a, b) => a - b));
    expect(exchangeQuestions(watch(many, [track(1), track(2), track(4)]))).toEqual([]);
    expect(exchangeQuestions(watch(many, [track(1), track(1, true), track(4)])).length).toBeGreaterThan(0);
  });
});

// round 1368.
describe("the exchange's second question", () => {
  it("offers four moves with the winning one among them, and none when the game doesn't say", () => {
    const [q] = exchangeQuestions(watch([punish(4, 1000, 1100)]), zero);
    expect(q.move).not.toBeNull();
    expect(q.moveChoices).toHaveLength(4);
    expect(q.moveChoices).toContain(q.move);
    expect(new Set(q.moveChoices).size).toBe(4);
    const [plain] = exchangeQuestions(watch([{ ...punish(4, 1000, 1100), hits: undefined } as ReplayEvent]), zero);
    expect(plain.move).toBeNull();
    expect(plain.moveChoices).toEqual([]);
  });
});
