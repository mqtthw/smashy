// The parry trainer's painted fighters (round 1674, tools/ultimate-files/paint.mjs): sheets by what's shown together, so
// an attack downloads the attacker's stand and that move, and the defender's stand and shield, and nothing else.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { sheetsFor, type Outlines } from "@/lib/outlines";
import { PARRY_CAST } from "@/lib/parry.data";
import { STRIP, OVERLAP } from "@/lib/decodedImage";

const DIR = "public/outlines/ultimate/parry";
const SHIELD = ["GuardOn", "Guard", "GuardOff", "GuardDamage", "Damage"];

describe("sheetsFor", () => {
  it("names only the sheets those states are on, a partner's too", () => {
    const pic = (n: number) => [n, 0, 0, 1, 1, 0, 0];
    const o = { unit: 4, states: {}, sprites: { cells: 12, sheets: ["a", "b", "c", "d"], frames: { Wait: [pic(0), 0], "Wait#partner": [pic(3)], Fsmash: [pic(1), pic(2)] } } } as Outlines;
    expect(sheetsFor(o, ["Wait"])).toEqual([0, 3]);
    expect(sheetsFor(o, ["Fsmash", "Nothing"])).toEqual([1, 2]);
  });
});

describe.skipIf(!fs.existsSync(DIR))("the parry trainer's pictures", () => {
  it.each(Object.keys(PARRY_CAST) as (keyof typeof PARRY_CAST)[])("%s", (who) => {
    const o = JSON.parse(fs.readFileSync(`${DIR}/${who}.json`, "utf8")) as Outlines;
    const { frames, sheets, cells } = o.sprites!;
    expect(cells).toBe(12);
    for (const s of sheets) expect(fs.existsSync(`${DIR}/${s.split("?")[0]}`), s).toBe(true);
    const cast = PARRY_CAST[who];
    const moves = Object.values(cast.moves).map((m) => m.state);
    // Every frame that can be shown has a picture.
    for (const state of ["Wait", ...SHIELD, ...moves]) {
      if (!o.states[state]) continue; // Yoshi has no shield-hit pose of his own
      expect(frames[state]?.length, `${who} ${state}`).toBeGreaterThanOrEqual(o.states[state].length);
      o.states[state].forEach((loops, i) => loops.length && expect(frames[state][i], `${who} ${state} ${i + 1}`).toBeTruthy());
    }
    // A move shares its sheets with nothing else, and no sheet is tall enough to be cut into strips.
    for (const m of moves) for (const n of sheetsFor(o, [m])) expect(sheetsFor(o, ["Wait", ...SHIELD, ...moves.filter((x) => x !== m)])).not.toContain(n);
    for (const list of Object.values(frames)) for (const f of list) if (f) expect(f[2] + f[4]).toBeLessThanOrEqual(STRIP + OVERLAP);
  });
});
