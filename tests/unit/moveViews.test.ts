// Guess the move's and Which is faster?'s pictures (round 1027): made from the game by build-moveviews.mjs, they must
// agree with the numbers the quizzes ask about (meleeMoves.data.ts, read from the same game by build-moves.mjs).
// The files are kept out of the public copy, so there this is skipped.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { MELEE_MOVES, MOVE_CHARS } from "@/lib/meleeMoves.data";

const dir = "public/outlines/melee/moves";
const STATES: Record<string, string> = { jab: "Attack11", dashAttack: "AttackDash", ftilt: "AttackS3S", utilt: "AttackHi3", dtilt: "AttackLw3", fsmash: "AttackS4", usmash: "AttackHi4", dsmash: "AttackLw4", nair: "AttackAirN", fair: "AttackAirF", bair: "AttackAirB", uair: "AttackAirHi", dair: "AttackAirLw", grab: "Catch", dashGrab: "CatchDash" };

describe.skipIf(!fs.existsSync(dir))("the quizzes' move pictures", () => {
  it("show every move with its hitboxes out on the frames the quiz counts", () => {
    for (const c of MOVE_CHARS) {
      const f = JSON.parse(fs.readFileSync(`${dir}/${c}.json`, "utf8")) as { states: Record<string, unknown[]>; hits: Record<string, [number, [number, number, number, number][]][]> };
      for (const [m, d] of Object.entries(MELEE_MOVES[c])) {
        const hits = f.hits[m];
        expect(f.states[STATES[m]]?.length, `${c} ${m}`).toBeGreaterThan(0);
        expect(hits?.[0][0], `${c} ${m} first frame`).toBe(d!.start);
        const grab = m === "grab" || m === "dashGrab";
        // Each hit of the strip has its boxes, in its own colour, on its frames.
        d!.hits.forEach(([from, to], i) => {
          expect(hits.some(([fr, boxes]) => fr >= from && fr <= to && boxes.some((b) => b[3] === (grab ? 0 : i))), `${c} ${m} hit ${i + 1}`).toBe(true);
        });
        expect(new Set(hits.flatMap(([, boxes]) => boxes.map((b) => b[3]))).size, `${c} ${m} hits`).toBe(d!.hits.length);
      }
    }
  });
});

// Round 1032: every outline file has inner lines for every frame, and Marth's has his sword trail, recorded on the
// frames his scripts switch it on (his forward smash: on at frame 5, off at 14, so frames 5-13).
describe.skipIf(!fs.existsSync(dir))("the outlines' inner lines and Marth's sword trail", () => {
  const sets = ["public/outlines/melee", "public/outlines/melee/kill", dir];
  it("has lines for every frame of every state", () => {
    for (const set of sets)
      for (const name of fs.readdirSync(set).filter((n) => n.endsWith(".json"))) {
        const f = JSON.parse(fs.readFileSync(`${set}/${name}`, "utf8")) as { states: Record<string, unknown[]>; lines?: Record<string, unknown[]> };
        for (const [state, frames] of Object.entries(f.states)) expect(f.lines?.[state]?.length, `${set}/${name} ${state}`).toBe(frames.length);
      }
  });
  it("records Marth's sword on his trail's frames only", () => {
    const f = JSON.parse(fs.readFileSync(`${dir}/marth.json`, "utf8")) as { trail?: { from: number; to: number }; swords?: Record<string, (number[] | 0)[]> };
    expect(f.trail).toMatchObject({ from: 1.75, to: 9.63 });
    // Round 1033: each recorded frame has the sword's depth too ([x, y, depth, dx, dy, ddepth]), for the curve.
    expect((f.swords?.AttackS4 ?? []).filter(Boolean).every((e) => (e as number[]).length === 6)).toBe(true);
    const on = (f.swords?.AttackS4 ?? []).flatMap((e, i) => (e ? [i + 1] : []));
    expect(on).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13]);
    const fox = JSON.parse(fs.readFileSync(`${dir}/fox.json`, "utf8")) as { trail?: unknown };
    expect(fox.trail).toBeUndefined();
  });
});

// Round 1035: hitboxes as the game tests them (ftcoll.c): a ball on the frame it's made, then swept from last frame's
// place. Marth's forward smash: its boxes are made on frame 10 (balls), and on 11 they're swept capsules.
describe.skipIf(!fs.existsSync(dir))("the quizzes' hitboxes as the game sweeps them", () => {
  it("are balls on their first frame and capsules after", () => {
    const f = JSON.parse(fs.readFileSync(`${dir}/marth.json`, "utf8")) as { hits: Record<string, [number, number[][]][]> };
    const at = (n: number) => f.hits.fsmash.find(([fr]) => fr === n)![1];
    expect(at(10).every((b) => b.length === 4)).toBe(true);
    expect(at(11).every((b) => b.length === 6)).toBe(true);
  });
});
