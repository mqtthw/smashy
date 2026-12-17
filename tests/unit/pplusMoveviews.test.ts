// Project+'s move pictures (round 1194, tools/pplus/build-moveviews.mjs): every move the frame quizzes can ask about
// has a picture, and the picture's hitboxes are out on exactly the frames the quiz's data says. Skipped where the
// files aren't there (the public copy has none of the games' files).
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MOVE_STATES } from "@/components/arcade/MoveReplay";
import { gameFile } from "@/lib/gameFiles";
import type { MoveKey } from "@/lib/meleeMoves.data";
import { PPLUS_FRAMES } from "@/lib/pplusFrames";

const DIR = "public/outlines/pplus/moves";
type File = { unit: number; states: Record<string, number[][][]>; hits: Record<string, [number, number[][]][]> };
const read = (who: string): File => JSON.parse(readFileSync(`${DIR}/${who}.json`, "utf8"));

describe("Project+ move pictures (round 1194)", () => {
  it("has its own address, with a fingerprint", () => {
    expect(gameFile("pplus/moves/fox.json").split("?")[0]).toBe("/outlines/pplus/moves/fox.json");
    expect(gameFile("moves/fox.json").split("?")[0]).toBe("/outlines/melee/moves/fox.json");
    if (existsSync(DIR)) expect(gameFile("pplus/moves/fox.json")).toMatch(/\?h=[0-9a-f]{10}$/);
  });

  it.each(Object.keys(PPLUS_FRAMES))("%s: a picture of every quiz move, hitboxes on the quiz's frames", (who) => {
    if (!existsSync(DIR)) return;
    const file = read(who);
    for (const [move, data] of Object.entries(PPLUS_FRAMES[who])) {
      const frames = file.states[MOVE_STATES[move as MoveKey]];
      expect(frames, `${who} ${move}`).toBeDefined();
      // An outline on every frame until the fighter can act again.
      expect(frames.length, `${who} ${move}`).toBeGreaterThanOrEqual(data!.total);
      expect(frames.slice(0, data!.total).every((loops) => loops.length > 0), `${who} ${move} has an empty frame`).toBe(true);
      const out = new Set((file.hits[move] ?? []).map(([f]) => f));
      const want = new Set(data!.hits.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)));
      expect([...out].sort((a, b) => a - b), `${who} ${move}`).toEqual([...want].sort((a, b) => a - b));
    }
  });

  it("puts Fox's boxes where Melee's are", () => {
    if (!existsSync(DIR) || !existsSync("public/outlines/melee/moves/fox.json")) return;
    const pplus = read("fox");
    const melee: File = JSON.parse(readFileSync("public/outlines/melee/moves/fox.json", "utf8"));
    // The grab rides the root: the same place to a hundredth of a unit. (Melee's file carries each box's place the
    // frame before as well; only x, y are compared.)
    const [px, py] = pplus.hits.grab[0][1][0];
    const [mx, my] = melee.hits.grab[0][1][0];
    expect(Math.hypot(px - mx, py - my)).toBeLessThan(0.05);
    // The forward smash rides the leg: within three units on its first frame.
    const p = pplus.hits.fsmash[0], m = melee.hits.fsmash[0];
    expect(p[0]).toBe(m[0]);
    p[1].forEach((box, i) => expect(Math.hypot(box[0] - m[1][i][0], box[1] - m[1][i][1])).toBeLessThan(3));
  });

  it("draws Fox as tall as Melee's Fox", () => {
    if (!existsSync(DIR) || !existsSync("public/outlines/melee/moves/fox.json")) return;
    const top = (f: File) => {
      let best = 0;
      for (const d of f.states.Attack11[0]) for (let k = 1, y = 0; k < d.length; k += 2) best = Math.max(best, -(y = k === 1 ? d[k] : y + d[k]) / f.unit);
      return best;
    };
    const melee: File = JSON.parse(readFileSync("public/outlines/melee/moves/fox.json", "utf8"));
    expect(Math.abs(top(read("fox")) - top(melee))).toBeLessThan(1.5);
  });
});

describe("Project+ move pictures: things a move brings out (round 1199)", () => {
  // How far forward the outline reaches on a frame, in game units.
  const reach = (who: string, state: string, frame: number) => {
    let most = -Infinity;
    const file = read(who);
    for (const d of file.states[state][frame - 1]) for (let k = 0, x = 0; k < d.length; k += 2) most = Math.max(most, (x = k ? x + d[k] : d[k]) / file.unit);
    return most;
  };
  it("draws Lucas's Rope Snake, Samus's grapple beam and Zero Suit Samus's whip out past the fighter", () => {
    if (!existsSync(DIR)) return;
    expect(reach("lucas", "CatchDash", 19)).toBeGreaterThan(30); // the rope's far end, past his last grab box (23)
    expect(reach("samus", "CatchDash", 17)).toBeGreaterThan(20);
    expect(reach("zero-suit-samus", "AttackS4", 20)).toBeGreaterThan(20);
  });
  it("leaves out what the script doesn't bring out: Zero Suit Samus's grab is a plain one in Project+", () => {
    if (!existsSync(DIR)) return;
    expect(reach("zero-suit-samus", "Catch", 7)).toBeLessThan(16);
  });
  // Round 1200: the whip's hitboxes are in Zero Suit Samus's own scripts (rukaidata lists the same ones); the whip's
  // own script only shows and hides it. Her up smash's last hit reaches 30 units up, her forward smash 12 forward.
  it("keeps Zero Suit Samus's whip hitboxes, which her own scripts make", () => {
    if (!existsSync(DIR)) return;
    const file = read("zero-suit-samus");
    const top = Math.max(...file.hits.usmash.flatMap(([, boxes]) => boxes.map(([, y]) => y)));
    const front = Math.max(...file.hits.fsmash.flatMap(([, boxes]) => boxes.map(([x]) => x)));
    expect(top).toBeCloseTo(30, 0);
    expect(front).toBeCloseTo(12, 0);
  });
});
