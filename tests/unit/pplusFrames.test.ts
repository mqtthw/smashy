import { describe, expect, it } from "vitest";
import { CHARACTERS } from "@/lib/characters";
import { MELEE_MOVES, MOVE_KEYS } from "@/lib/meleeMoves.data";
import { newPplusDuel, newPplusMoveGuess, pplusAllMoves, PPLUS_FRAMES } from "@/lib/pplusFrames";

// A seeded random, so each run asks the same questions.
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe("Project+'s move frames (round 1193)", () => {
  it("has every Project+ character Smashy lists, each with enough moves for Guess the move", () => {
    expect(Object.keys(PPLUS_FRAMES).sort()).toEqual(CHARACTERS.pplus.map((c) => c.key).sort());
    for (const moves of Object.values(PPLUS_FRAMES)) expect(Object.keys(moves).filter((m) => m !== "grab" && m !== "dashGrab").length).toBeGreaterThanOrEqual(4);
    expect(pplusAllMoves().length).toBeGreaterThan(500);
  });

  it("read the frames each rule was checked on, which are Melee's", () => {
    const fox = PPLUS_FRAMES.fox;
    // Waits and "allow interrupt": neutral air.
    expect(fox.nair).toMatchObject({ start: 4, end: 31, total: 41, damage: 12 });
    // The start animation of a smash is added: the script alone says 9 and 36.
    expect(fox.fsmash).toMatchObject({ start: 12, end: 22, total: 39 });
    // An animation speed change moves the clock too.
    expect(fox.uair).toMatchObject({ total: 35, hits: [[8, 9, 4], [11, 14, 13]] });
    // A loop repeats its hits, and with no "allow interrupt" the animation's length is the total.
    expect(fox.dair!.hits.map(([a, b]) => `${a}-${b}`)).toEqual(["5-6", "8-9", "11-12", "14-15", "17-18", "20-21", "23-24"]);
    expect(fox.dair!.total).toBe(49);
    // A speed change that lands between two frames (Sheik's up air), and a grab.
    expect(PPLUS_FRAMES.sheik.uair).toMatchObject({ start: MELEE_MOVES.sheik.uair!.start, end: MELEE_MOVES.sheik.uair!.end, total: MELEE_MOVES.sheik.uair!.total });
    expect(PPLUS_FRAMES.marth.grab).toMatchObject({ start: 7, end: 8, total: 30, damage: 0 });
  });

  it("agrees with Melee on when most shared moves first hit", () => {
    // Project+ keeps Melee's frames for the characters both have, bar its own balance changes; a reading that was
    // off would break far more than those.
    let same = 0, all = 0;
    for (const [char, moves] of Object.entries(MELEE_MOVES)) {
      for (const [key, m] of Object.entries(moves)) {
        const p = PPLUS_FRAMES[char]?.[key as keyof typeof moves];
        if (!p || (char === "ganondorf" && key === "utilt")) continue; // Project+ made it a quick move: frame 25, not 81
        all++;
        if (p.start === m!.start) same++;
      }
    }
    expect(all).toBeGreaterThan(130);
    expect(same / all).toBeGreaterThan(0.9);
  });

  it("keeps every move in a sane shape", () => {
    for (const { char, move, data } of pplusAllMoves()) {
      const where = `${char} ${move}`;
      expect(MOVE_KEYS, where).toContain(move);
      expect(data.start, where).toBeGreaterThanOrEqual(1);
      expect(data.start, where).toBeLessThanOrEqual(40);
      expect(data.total, where).toBeGreaterThanOrEqual(10);
      expect(data.total, where).toBeLessThanOrEqual(95); // Toon Link's dash grab, a hookshot: 93
      expect(data.end, where).toBeLessThanOrEqual(data.total);
      data.hits.forEach(([from, to, damage], i) => {
        expect(to, where).toBeGreaterThanOrEqual(from);
        if (i) expect(from, where).toBeGreaterThan(data.hits[i - 1][1] + 1); // touching hits were joined
        expect(damage, where).toBeGreaterThanOrEqual(move === "grab" || move === "dashGrab" ? 0 : 1);
        expect(damage, where).toBeLessThanOrEqual(30);
      });
    }
  });

  it("asks Which is faster? and Guess the move from Project+'s moves", () => {
    const rand = seeded(11);
    for (let i = 0; i < 60; i++) {
      const d = newPplusDuel(rand);
      expect(d[d.answer].data.start).toBeLessThan(d[d.answer === "a" ? "b" : "a"].data.start);
      const g = newPplusMoveGuess(rand);
      expect(g.options).toHaveLength(4);
      expect(g.options).toContain(g.answer);
      expect(new Set(g.options).size).toBe(4);
      expect(PPLUS_FRAMES[g.char][g.answer]).toBe(g.data);
    }
  });
});

describe("Project+'s dash grabs (as the scripts read)", () => {
  it("has them, a frame earlier than Melee's for Fox, as rukaidata.com also lists", () => {
    // rukaidata.com/P+/<fighter>/subactions/CatchDash.html: Fox 11-12, Sheik 8-9, Captain Falcon 11-12, Marth 9-10.
    expect(PPLUS_FRAMES.fox.dashGrab).toMatchObject({ start: 11, end: 12, total: 39, damage: 0 });
    expect(PPLUS_FRAMES.sheik.dashGrab).toMatchObject({ start: 8, end: 9 });
    expect(PPLUS_FRAMES["captain-falcon"].dashGrab).toMatchObject({ start: 11, end: 12 });
    expect(PPLUS_FRAMES.marth.dashGrab).toMatchObject({ start: 9, end: 10 });
    expect(Object.values(PPLUS_FRAMES).filter((m) => m.dashGrab).length).toBe(41); // all but Olimar, whose Pikmin grab
  });
});
