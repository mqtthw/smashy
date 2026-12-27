// Round 1663: the power shield trainer's and Wobble's rules.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import recorded from "../fixtures/meleeTiming.json";
import { CONSOLE_DELAY, FALCO, FOX, HOPS, PS_WINDOW, SWINGS, hopHeight, hopReturn, judgeTry, nextTry, playTry, pressWindow, pressedAt, type PsHold, type PsTry, type Swinger } from "@/lib/powershield";
import { DELAY_MAX, PULSE_MS, TAPS, delayFrom, readDelay, tapOffset } from "@/lib/tapDelay";
import { BEAT_FRAMES, DAMAGE, GOAL_PERCENT, HOLDS, MOVES, NANA_LATE, playHold, pressBy, rhythm, shownPercent, whyOver } from "@/lib/wobble";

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

/** A recording's try, as the trainer would deal it. */
const tryOf = (r: (typeof recorded.shield)[number]): PsTry =>
  r.mode === "laser"
    ? { mode: "fox", who: "fox", wait: 0, travel: r.travel, lead: FOX.out + r.travel }
    : { mode: "swing", who: r.who as Swinger, wait: 0, lead: SWINGS[r.who as Swinger].hit };
const holdsOf = (r: (typeof recorded.shield)[number]): PsHold[] => (r.holds as (number | null)[][]).map(([down, up]) => ({ down: down as number, up }));

describe("the power shield, against Melee itself (round 1666)", () => {
  it.each(recorded.shield.map((r) => [`${r.who}, pressed ${JSON.stringify(r.holds)}`, r] as const))("%s", (_, r) => {
    const [tr, holds] = [tryOf(r), holdsOf(r)];
    const { meet } = playTry(tr, holds, r.at + 5);
    expect(meet).toMatchObject({ kind: r.kind, at: r.at });
    // What Marth is doing, frame by frame. (After a hit the recordings hold L in the air or in the flinch: not the trainer's.)
    const until = r.kind === "hit" ? r.at : 79;
    for (let f = 0; f < until; f++) {
      const act = r.acts.findLast(([from]) => (from as number) <= f)?.[1];
      expect(`${f} ${playTry(tr, holds, f).marth.act}`).toBe(`${f} ${act}`);
    }
    if (r.slid) for (const [i, x] of r.slid.entries()) expect(Math.abs(playTry(tr, holds, r.at + i).marth.slid - x)).toBeLessThan(r.who === "ganondorf" && r.kind === "block" ? 0.31 : 0.05); // (Ganondorf's body stops Marth's back for a frame)
    // (Some recordings began before the shield was quite full again.)
    if (r.kind !== "hit") for (const [f, x] of r.health) expect(Math.abs(playTry(tr, holds, f).marth.health - x)).toBeLessThan(0.3);
  });
});

describe("Falco's short-hop lasers, against Melee itself (round 1666)", () => {
  const hop = (fire: number) => HOPS.find((h) => h.fire === fire)!;
  it.each(recorded.hops.map((r) => [`B on frame ${r.fire}, ${r.travel} frames of flight, pressed ${JSON.stringify(r.holds)}${r.start < 60 ? ` with ${r.start} of shield` : ""}`, r] as const))("%s", (_, r) => {
    const tr: PsTry = { mode: "laser", who: "falco", hop: hop(r.fire), wait: 0, travel: r.travel, lead: r.fire + FALCO.out + r.travel };
    // A recording that began with a worn shield: one held for as long as that takes.
    const holds: PsHold[] = (r.holds as (number | null)[][]).map(([down, up]) => ({ down: (down as number) - Math.round((60 - r.start) / 0.28), up }));
    const { meet, marth } = playTry(tr, holds, r.at);
    expect(playTry(tr, holds, r.at + 1).meet?.kind).toBe(r.kind);
    if (r.start < 60) return void expect(Math.abs(playTry(tr, holds, r.at + 1).meet!.at - r.at)).toBeLessThan(2); // (one that just catches it can be a frame later)
    expect(meet?.at).toBe(r.at);
    // (Falco had hit with several by some of these, and a stale laser takes 0.7 less and pushes less: the trainer's are fresh.)
    const stale = Math.abs(marth.health - r.health!) > 0.3;
    expect(Math.abs(marth.health + (stale ? 0.7 : 0) - r.health!)).toBeLessThan(0.3);
    const until = r.kind === "hit" ? r.at : r.until;
    for (let f = 0; f <= until; f++) expect(`${f} ${playTry(tr, holds, f).marth.act}`).toBe(`${f} ${r.acts.findLast(([from]) => (from as number) <= f)?.[1]}`);
    if (r.slid) for (const [i, x] of r.slid.entries()) {
      const { slid } = playTry(tr, holds, r.at + i).marth;
      if (stale) expect(x).toBeLessThanOrEqual(slid + 0.05);
      else expect(Math.abs(slid - x)).toBeLessThan(0.05);
    }
  });
  it("puts Falco where he was, and has the reflected laser meet him or go over", () => {
    expect([5, 10, 16, 22, 29].map((f) => Math.round(hopHeight(hop(18), f) * 100) / 100)).toEqual([1.9, 8.85, 11.58, 8.19, -3.5]);
    expect(hopHeight(hop(18), 30)).toBe(0);
    expect(hopHeight(hop(12), 30)).toBeCloseTo(-5.85);
    expect([hopReturn(hop(16), 8), hopReturn(hop(14), 8), hopReturn(hop(13), 9), hopReturn(hop(13), 12), hopReturn(hop(12), 10), hopReturn(hop(12), 13)]).toEqual([46, 48, null, 52, null, 55]);
  });
  it("only deals lasers that reach Marth, however he stands, and that a well-timed press sends back", () => {
    for (const h of HOPS) for (const travel of h.travel) {
      const tr: PsTry = { mode: "laser", who: "falco", hop: h, wait: 0, travel, lead: h.fire + FALCO.out + travel };
      expect(playTry(tr, [], tr.lead).meet?.kind).toBe("hit");
      for (const press of [0, 1]) expect(playTry(tr, [{ down: tr.lead - press, up: null }], tr.lead).meet?.kind).toBe("reflect");
      expect(playTry(tr, [{ down: tr.lead - 2, up: null }], tr.lead).meet?.kind).toBe("block");
      expect(playTry(tr, [{ down: -100, up: null }], tr.lead + 1).meet).not.toBeNull();
    }
  });
  it("deals low, mid and high ones as often, or only the height asked for", () => {
    const seen = { low: 0, mid: 0, high: 0 };
    for (let i = 0; i < 900; i++) {
      const tr = nextTry("laser", Math.random);
      if (tr.mode === "laser") seen[tr.hop.height]++;
      expect(nextTry("laser", Math.random, "low")).toMatchObject({ hop: { height: "low" } });
    }
    for (const n of Object.values(seen)) expect(n).toBeGreaterThan(220);
  });
});

describe("the power shield", () => {
  const laser: PsTry = { mode: "laser", who: "falco", hop: HOPS[2], wait: 0, travel: 5, lead: 33 };
  const smash: PsTry = { mode: "swing", who: "bowser", wait: 0, lead: 28 };
  const judged = (tr: PsTry, ...holds: PsHold[]) => judgeTry(tr, holds, playTry(tr, holds, 90).meet!).verdict;
  const held = (down: number): PsHold => ({ down, up: null });
  it("says how a press did, in frames", () => {
    expect(judged(laser, held(33))).toEqual({ kind: "in", frame: 1 });
    expect(judged(laser, held(32))).toEqual({ kind: "in", frame: 2 });
    expect(judged(laser, held(31))).toEqual({ kind: "early", by: 1 });
    expect(judged(laser, held(30))).toEqual({ kind: "early", by: 2 });
    expect(judged(laser, held(34))).toEqual({ kind: "late", by: 1 });
    expect(judged(laser, { down: 20, up: 22 })).toEqual({ kind: "dropped", by: 12 });
    expect(judged(laser)).toEqual({ kind: "missed" });
    expect(judged(laser, { down: 5, up: 7 }, held(33))).toEqual({ kind: "in", frame: 1 });
  });
  it("gives an attack four frames, and Bowser's a fifth: it reaches Marth a frame after his shield", () => {
    expect(pressWindow(laser)).toEqual([32, 33]);
    expect(pressWindow(smash)).toEqual([25, 29]);
    for (let f = 25; f <= 29; f++) expect(judged(smash, held(f)).kind).toBe("in");
    expect(judged(smash, held(24))).toEqual({ kind: "early", by: 1 });
    expect(judged(smash, held(30))).toEqual({ kind: "late", by: 1 });
    expect(PS_WINDOW.swing).toBe(4);
  });
  it("counts a press as if it had the console's delay in place of the player's", () => {
    expect(pressedAt(1000, CONSOLE_DELAY)).toBe(1000);
    expect(pressedAt(1000, 100)).toBe(1000 - 100 + CONSOLE_DELAY);
  });
  it("deals Fox's lasers and all four attacks", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const shot = nextTry("fox", Math.random);
      if (shot.mode !== "fox") throw new Error("not Fox's");
      const { out, travel } = FOX;
      expect(shot.travel).toBeGreaterThanOrEqual(travel[0]);
      expect(shot.travel).toBeLessThanOrEqual(travel[1]);
      expect(shot.lead).toBe(out + shot.travel);
      const swing = nextTry("swing", Math.random);
      if (swing.mode !== "swing") throw new Error("not an attack");
      expect(swing.lead).toBe(SWINGS[swing.who].hit);
      seen.add(shot.who).add(swing.who);
    }
    expect(seen.size).toBe(5);
  });
});

// Against the disc's own files (not in the public copy).
const DIR = "public/outlines/melee/timing/";
describe.skipIf(!existsSync(DIR))("the numbers in the games match the fighters' files (round 1664)", () => {
  const read = (who: string) => JSON.parse(readFileSync(`${DIR}${who}.json`, "utf8"));
  // The animation is on its frame 1 as the count starts, so frame 20 of the count is its 21st: the move's first frame
  // that hits, or the next (Captain Falcon's fist and Ganondorf's elbow only reach on their second).
  it.each(Object.keys(SWINGS) as Swinger[])("%s hits on that frame", (who) => {
    const late = who === "captain-falcon" || who === "ganondorf" ? 1 : 0;
    expect(read(who).timing.hits[SWINGS[who].state].frame + late).toBe(SWINGS[who].hit + 1);
  });
  it("Fox's shot leaves while the Blaster is out, and so does Falco's, on his loop's 8th frame", () => {
    const { out, loop, end, stand } = FOX;
    const o = read("fox");
    expect(out - loop).toBe(5);
    expect(o.timing.muzzle.SpecialNLoop[out - loop - 1][0]).toBeGreaterThan(5);
    expect(o.states.SpecialNLoop).toHaveLength(end - loop);
    expect(stand - end).toBeLessThanOrEqual(o.states.SpecialNEnd.length);
    const falco = read("falco");
    expect(falco.timing.marks.SpecialAirNLoop[0][0]).toBe(FALCO.out - FALCO.draw);
    // The laser comes out where the muzzle is: that far ahead, and as high over his feet as each hop's laser flies.
    const [x, y] = falco.timing.muzzle.SpecialAirNLoop[FALCO.out - FALCO.draw - 1];
    expect(Math.abs(x - FALCO.muzzle)).toBeLessThan(5);
    for (const h of HOPS) expect(Math.abs(hopHeight(h, h.fire + FALCO.out) + y - h.y)).toBeLessThan(5);
  });
  it("Popo's pummel hits 12 frames after the press and Nana's tilt 11", () => {
    expect(read("popo").timing.hits.CatchAttack).toMatchObject({ frame: MOVES.pummel.hit, move: { damage: DAMAGE.pummel } });
    expect(read("nana").timing.hits.AttackS3S).toMatchObject({ frame: MOVES.tilt.hit, move: { damage: 2 * DAMAGE.tilt } });
    expect(NANA_LATE + MOVES.tilt.hit - 1).toBe(11);
  });
});

/** Presses this many frames apart. */
const every = (gap: number, n = 110) => Array.from({ length: n }, (_, i) => i * gap);

describe("Wobble, against Melee itself (round 1666)", () => {
  it.each(recorded.wobble.map((r) => [`${r.n} presses ${r.gap} frames apart`, r] as const))("%s", (_, r) => {
    const h = playHold(every(r.gap, r.n), r.out! + 40, r.nanaFree!);
    expect(h.out).toBe(r.out);
    const kept = r.hits.filter(([at]) => at <= r.out!);
    expect(h.hits.filter((x) => x.at <= r.out!).map((x) => x.at)).toEqual(kept.map(([at]) => at));
    // Damage, where the recording began with nothing stale.
    if (kept[0][1] === 3) for (const [i, [, damage]] of kept.entries()) expect(Math.abs(h.hits[i].damage - damage)).toBeLessThan(0.05);
  });
});

describe("Wobble", () => {
  it("holds for ever at 200 presses a minute, the climbers in turn, to 300%", () => {
    const h = playHold(every(BEAT_FRAMES), 109 * BEAT_FRAMES + 12);
    expect(h.out).toBeNull();
    expect(h.wasted).toHaveLength(0);
    expect(h.moves.slice(0, 4).map((x) => x.by)).toEqual(["pummel", "tilt", "pummel", "tilt"]);
    expect(shownPercent(h)).toBeGreaterThanOrEqual(GOAL_PERCENT);
    expect(whyOver(h)).toBe("goal");
    expect(rhythm(every(300, 20))).toEqual({ bpm: 200, off: 0 });
  });
  it("holds at every gap from 16 to 22 frames and no other", () => {
    for (let gap = 12; gap <= 26; gap++) {
      const h = playHold(every(gap), 109 * gap);
      expect(`${gap} ${h.out === null}`).toBe(`${gap} ${gap >= HOLDS[0] && gap <= HOLDS[1]}`);
      if (gap === HOLDS[0] - 1) expect(whyOver(h)).toBe("fast");
      if (gap === HOLDS[1] + 1) expect(whyOver(h)).toBe("slow");
    }
  });
  it("runs out by itself, and says when the next press has to come", () => {
    expect(playHold([], 80).out).toBe(52);
    for (const n of [1, 2, 3, 8, 9, 20]) {
      const p = every(BEAT_FRAMES, n);
      const by = pressBy(p, p[n - 1] + 6)!;
      expect(playHold([...p, by], by + 14).out).toBeNull();
      expect(playHold([...p, by + 2], by + 16).out).not.toBeNull();
    }
  });
});
