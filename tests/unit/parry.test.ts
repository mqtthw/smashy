import { describe, expect, it } from "vitest";
import { PARRY_CAST, PARRY_WINDOW, SHIELD_DROP } from "@/lib/parry.data";
import { attackFrame, judgeParry, nextAttack } from "@/lib/parry";

describe("the parry trainer (round 1381)", () => {
  it("has the game's own window and shield drop", () => {
    expect(PARRY_WINDOW).toBe(5);
    expect(SHIELD_DROP).toBe(11);
  });

  it("parries a hit on the first five frames after letting go", () => {
    expect(judgeParry(15, 15)).toEqual({ result: "parry", gap: 0 });
    expect(judgeParry(15, 11)).toEqual({ result: "parry", gap: 4 });
    expect(judgeParry(15, 10)).toEqual({ result: "early", gap: 5 });
    expect(judgeParry(15, -20)).toEqual({ result: "early", gap: 35 });
  });

  it("only shields when still holding, or letting go after the hit", () => {
    expect(judgeParry(15, null)).toEqual({ result: "shield", gap: null });
    expect(judgeParry(15, 16)).toEqual({ result: "shield", gap: null });
  });

  it("counts frames from the attack's start", () => {
    expect(attackFrame(0)).toBe(1);
    expect(attackFrame(16)).toBe(1);
    expect(attackFrame(17)).toBe(2);
    expect(attackFrame(1000)).toBe(61);
  });

  it("deals a fighter's move against someone else, never the same attack twice running", () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let last = nextAttack(random);
    for (let i = 0; i < 200; i++) {
      const next = nextAttack(random, last);
      expect(next.defender).not.toBe(next.attacker);
      expect(PARRY_CAST[next.attacker].moves).toHaveProperty(next.move);
      expect(next.attacker === last.attacker && next.move === last.move).toBe(false);
      last = next;
    }
  });

  it("only keeps moves whose hit falls inside their animation", () => {
    for (const f of Object.values(PARRY_CAST)) for (const m of Object.values(f.moves)) expect(m.hit).toBeLessThan(m.frames);
  });
});
