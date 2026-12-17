// Tech moves from replay frames (lib/slippiTech.ts): made-up frame runs in Melee's action state numbers.
import { describe, expect, it } from "vitest";
import { countTechMoves, invincibilityLeft } from "@/lib/slippiTech";

/** Frames from [state, how many frames, hurtbox state] runs. */
function run(parts: [number, number, number?][]) {
  const states: number[] = [];
  const hurt: (number | null)[] = [];
  for (const [s, n, h = 0] of parts)
    for (let i = 0; i < n; i++) {
      states.push(s);
      hurt.push(h);
    }
  return { states, hurt };
}
const count = (parts: [number, number, number?][], shine = false) => {
  const { states, hurt } = run(parts);
  return countTechMoves(states, hurt, shine, 3, 1);
};

describe("ledgedashes", () => {
  it("counts ledge → fall → double jump → air dodge → landing, with invincibility left", () => {
    const m = count([[14, 5], [252, 7, 2], [253, 5, 2], [29, 3, 2], [27, 4, 2], [236, 2, 2], [43, 10, 2], [14, 6, 2], [14, 20, 0]]);
    expect(m).toMatchObject({ wavedash: 3, waveland: 1, ledgedash: 1, ledgedashLeft: 1, ledgedashFrames: 6 });
    expect(m.waveshine).toBeUndefined();
  });
  it("counts a slow one with none left as a ledgedash without invincibility", () => {
    const m = count([[253, 60, 2], [29, 3, 0], [27, 4, 0], [236, 2, 0], [43, 10, 0], [14, 10, 0]]);
    expect(m).toMatchObject({ ledgedash: 1, ledgedashLeft: 0, ledgedashFrames: 0 });
  });
  it("leaves out a waveland that didn't start from the ledge, or took too long", () => {
    expect(count([[14, 5], [25, 3], [27, 4], [236, 2], [43, 10], [14, 5]]).ledgedash).toBe(0);
    expect(count([[253, 5, 2], [29, 50], [27, 4], [236, 2], [43, 10], [14, 5]]).ledgedash).toBe(0);
  });
  it("measures invincibility left, negative when hittable before acting", () => {
    const a = run([[43, 10, 2], [14, 4, 2], [14, 5, 0]]);
    expect(invincibilityLeft(a.states, a.hurt, 0)).toBe(4);
    const b = run([[43, 7, 2], [43, 3, 0], [14, 5, 0]]);
    expect(invincibilityLeft(b.states, b.hurt, 0)).toBe(-3);
    expect(invincibilityLeft([43, 14], [null, null], 0)).toBeNull();
  });
});

describe("shines (Fox and Falco)", () => {
  it("counts a waveshine: shine, jumpsquat, air dodge, landing", () => {
    expect(count([[14, 5], [360, 3], [361, 2], [24, 3], [236, 1], [43, 10], [14, 5]], true).waveshine).toBe(1);
    expect(count([[14, 5], [360, 3], [24, 3], [25, 1], [236, 1], [43, 10], [14, 5]], true).waveshine).toBe(1);
  });
  it("counts each shine jump-canceled into another shine", () => {
    const m = count([[14, 5], [360, 3], [361, 1], [24, 2], [360, 3], [361, 1], [24, 2], [360, 3], [363, 5], [14, 5]], true);
    expect(m.multishine).toBe(2);
    expect(m.waveshine).toBe(0);
  });
  it("leaves shines out for other characters, and a plain wavedash isn't a waveshine", () => {
    expect(count([[360, 3], [24, 2], [360, 3]], false).multishine).toBeUndefined();
    expect(count([[14, 5], [24, 3], [236, 1], [43, 10], [14, 5]], true).waveshine).toBe(0);
  });
});
