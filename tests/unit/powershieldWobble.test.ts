// Round 1663: the power shield trainer's and Wobble's rules.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { FRAME_MS, SHOOTERS, SWINGS, judgeShield, nextTry, shieldStun, type Swinger } from "@/lib/powershield";
import { DELAY_MAX, PULSE_MS, TAPS, delayFrom, readDelay, tapOffset } from "@/lib/tapDelay";
import { LANDS } from "@/components/arcade/wobbleScene";
import { BEAT_FRAMES, BUSY, DAMAGE, FRAME, GOAL_PERCENT, HOLD, holdPercent, isOut, newHold, pressHold, rhythm, whyOver } from "@/lib/wobble";

describe("measuring the delay", () => {
  it("counts a tap from the nearest pulse, either side", () => {
    expect(tapOffset(1000, 1000 + 3 * PULSE_MS + 45)).toBe(45);
    expect(tapOffset(1000, 1000 + 3 * PULSE_MS - 20)).toBe(-20);
  });
  it("takes the middle tap, leaves out the first few, and one slip doesn't move it", () => {
    const taps = [300, -200, 150, 90, 50, 52, 48, 51, 49, 50, 53, 220];
    expect(taps).toHaveLength(TAPS);
    expect(delayFrom(taps)).toMatchObject({ delay: 51, even: true });
  });
  it("says when the taps were all over the place", () => {
    expect(delayFrom([0, 0, 0, 0, -150, 120, 10, -90, 200, 60, -30, 140]).even).toBe(false);
    expect(delayFrom([]).even).toBe(false);
  });
  it("reads back what it saved, within reason", () => {
    expect(readDelay("")).toBeNull();
    expect(readDelay("nonsense")).toBeNull();
    expect(readDelay("48")).toBe(48);
    expect(readDelay("9999")).toBe(DELAY_MAX);
  });
});

describe("the power shield", () => {
  const at = (mode: "laser" | "swing", framesBefore: number) => judgeShield(mode, 1000, 1000 - framesBefore * FRAME_MS);
  it("reflects a laser in the shield's first two frames only", () => {
    expect(at("laser", 0)).toEqual({ kind: "in", frame: 1 });
    expect(at("laser", 1)).toEqual({ kind: "in", frame: 2 });
    expect(at("laser", 1.9)).toEqual({ kind: "in", frame: 2 });
    expect(at("laser", 2)).toEqual({ kind: "early", by: 1 });
  });
  it("gives an attack four", () => {
    expect(at("swing", 3)).toEqual({ kind: "in", frame: 4 });
    expect(at("swing", 4)).toEqual({ kind: "early", by: 1 });
  });
  it("is late after the hit, and missed without a press", () => {
    expect(at("laser", -0.2)).toEqual({ kind: "late", by: 1 });
    expect(at("swing", -2.5)).toEqual({ kind: "late", by: 3 });
    expect(judgeShield("laser", 1000, null)).toEqual({ kind: "missed" });
  });
  it("deals both shooters and all four attacks, each meeting the shield when the move does", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const shot = nextTry("laser", Math.random);
      if (shot.mode !== "laser") throw new Error("not a laser");
      const { out, travel } = SHOOTERS[shot.who];
      expect(shot.travel).toBeGreaterThanOrEqual(travel[0]);
      expect(shot.travel).toBeLessThanOrEqual(travel[1]);
      expect(shot.lead).toBe(out + shot.travel);
      const swing = nextTry("swing", Math.random);
      if (swing.mode !== "swing") throw new Error("not an attack");
      expect(swing.lead).toBe(SWINGS[swing.who].hit - 1);
      seen.add(shot.who).add(swing.who);
    }
    expect(seen.size).toBe(6);
  });
  it("holds a shield as long as the game does (0.45 x damage + 2)", () => {
    expect(shieldStun(20)).toBeCloseTo(11);
  });
});

// Against the disc's own files (not in the public copy).
const DIR = "public/outlines/melee/timing/";
describe.skipIf(!existsSync(DIR))("the numbers in the games match the fighters' files (round 1664)", () => {
  const read = (who: string) => JSON.parse(readFileSync(`${DIR}${who}.json`, "utf8"));
  it.each(Object.keys(SWINGS) as Swinger[])("%s hits on that frame", (who) => {
    expect(read(who).timing.hits[SWINGS[who].state].frame).toBe(SWINGS[who].hit);
  });
  it.each(["falco", "fox"] as const)("%s's shot leaves while the Blaster is out", (who) => {
    const o = read(who);
    const inLoop = SHOOTERS[who].out - o.states.SpecialNStart.length;
    expect(inLoop).toBe(who === "falco" ? 15 : 4); // frames 16 and 5 of the loop
    expect(o.timing.muzzle.SpecialNLoop[inLoop][0]).toBeGreaterThan(5);
  });
  it("Popo's pummel and Nana's tilt land together, 12 frames after the press", () => {
    expect(read("popo").timing.hits.CatchAttack).toMatchObject({ frame: 12, move: { damage: DAMAGE.pummel } });
    expect(6 + read("nana").timing.hits.AttackS3S.frame).toBe(12);
    expect(read("nana").timing.hits.AttackS3S.move.damage).toBe(DAMAGE.tilt);
    expect(LANDS).toBe(11);
  });
});

describe("Wobble", () => {
  /** Presses this many frames apart until they're out or `max` presses; the hold. */
  const play = (every: number, max = 55) => {
    const h = newHold();
    for (let i = 0; i < max; i++) pressHold(h, i * every * FRAME);
    return h;
  };
  it("holds for ever at 200 presses a minute, the climbers in turn", () => {
    const h = play(BEAT_FRAMES);
    expect(h.hits).toHaveLength(55);
    expect(h.wasted).toHaveLength(0);
    expect(h.hits.slice(0, 4).map((x) => x.by)).toEqual(["pummel", "tilt", "pummel", "tilt"]);
    expect(holdPercent(h)).toBe(GOAL_PERCENT);
    expect(whyOver(h)).toBe("goal");
    expect(rhythm(h)).toEqual({ bpm: 200, off: 0 });
  });
  it("breaks when the presses are too slow", () => {
    const h = play(HOLD + 1);
    expect(h.hits).toHaveLength(1);
    expect(isOut(h, (HOLD + 1) * FRAME)).toBe(true);
    expect(whyOver(h)).toBe("slow");
  });
  it("breaks when they're too fast: a press while both are busy does nothing", () => {
    const h = play(15);
    expect(h.hits.length).toBeLessThan(6);
    expect(h.wasted.length).toBeGreaterThan(0);
    expect(whyOver(h)).toBe("fast");
  });
  it("still holds at the edges the rules allow", () => {
    expect(play(HOLD).hits).toHaveLength(55);
    expect(play(BUSY.tilt / 2 + 0.1).hits).toHaveLength(55);
  });
  it("a delay that's the same on every press changes nothing", () => {
    const h = newHold();
    for (let i = 0; i < 30; i++) pressHold(h, 83 + i * BEAT_FRAMES * FRAME);
    expect(h.hits).toHaveLength(30);
  });
});
