import { describe, expect, it } from "vitest";
import { CHARACTERS } from "@/lib/characters";
import { fly, knockback, STAGES } from "@/lib/diSurvival";
import { newPplusKillQuestion, pplusAngle, pplusAskable, pplusKillPercent, pplusLaunch } from "@/lib/pplusKill";
import { PPLUS_FIGHTERS, PPLUS_MOVES, PPLUS_STAGES } from "@/lib/pplusKill.data";

// A repeatable 0..1 sequence.
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

describe("Project+ Does it kill? data (round 1191)", () => {
  it("has every Project+ character Smashy lists, and no others", () => {
    const ours = CHARACTERS.pplus.map((c) => c.key).sort();
    expect(Object.keys(PPLUS_FIGHTERS).sort()).toEqual(ours);
    expect(Object.keys(PPLUS_MOVES).sort()).toEqual(ours);
  });

  it("read the numbers Project+ shares with Melee", () => {
    // The checks the reading was tested on: Fox's body, Marth's tipper, Final Destination and Battlefield.
    expect(PPLUS_FIGHTERS.fox).toEqual({ weight: 75, gravity: 0.23, fallSpeed: 2.8 });
    expect(PPLUS_MOVES.marth.fsmash).toEqual([20, 361, 80, 70]);
    expect(PPLUS_MOVES.fox.nair).toEqual([12, 361, 10, 100]);
    const fd = PPLUS_STAGES.find((s) => s.name === "Final Destination")!;
    expect([fd.left, fd.right, fd.top, fd.bottom]).toEqual([STAGES.fd.left, STAGES.fd.right, STAGES.fd.top, STAGES.fd.bottom]);
    expect(fd.edge).toBeCloseTo(STAGES.fd.edge, 1);
    expect(PPLUS_STAGES.find((s) => s.name === "Battlefield")!.edge).toBeCloseTo(STAGES.battlefield.edge, 3);
  });

  it("keeps every number in a sane range", () => {
    for (const f of Object.values(PPLUS_FIGHTERS)) {
      expect(f.weight).toBeGreaterThanOrEqual(55);
      expect(f.weight).toBeLessThanOrEqual(130);
      expect(f.gravity).toBeGreaterThan(0.04);
      expect(f.gravity).toBeLessThan(0.3);
      expect(f.fallSpeed).toBeGreaterThan(1);
      expect(f.fallSpeed).toBeLessThan(4);
    }
    for (const moves of Object.values(PPLUS_MOVES))
      for (const [damage, angle, base, growth] of Object.values(moves)) {
        expect(damage).toBeGreaterThan(0);
        expect(damage).toBeLessThanOrEqual(40);
        expect(angle).toBeGreaterThanOrEqual(0);
        expect(angle).toBeLessThanOrEqual(361);
        expect(base).toBeLessThanOrEqual(200);
        expect(growth).toBeGreaterThan(0);
      }
    for (const s of PPLUS_STAGES) {
      expect(s.left).toBeLessThan(-s.edge);
      expect(s.right).toBeGreaterThan(s.edge);
      expect(s.top).toBeGreaterThan(100);
      expect(s.bottom).toBeLessThan(-50);
    }
  });
});

describe("Project+ Does it kill? maths", () => {
  it("uses Melee's 361 angle: flat under 32 knockback, 44 degrees from 32.1", () => {
    expect(pplusAngle(361, 20)).toBe(0);
    expect(pplusAngle(361, 32.1)).toBe(44);
    expect(pplusAngle(361, 150)).toBe(44);
    expect(pplusAngle(80, 150)).toBe(80);
  });

  it("launches with Melee's knockback formula on the fighter's own weight", () => {
    const move = PPLUS_MOVES.marth.fsmash!;
    const l = pplusLaunch(move, 60, PPLUS_FIGHTERS.fox);
    expect(l.kb).toBeCloseTo(knockback({ damage: 20, base: 80, growth: 70 }, 60, 75), 6);
    expect(l.angle).toBe(44);
  });

  it("finds the first percent that kills, and it does kill there and not a percent under", () => {
    const fox = PPLUS_FIGHTERS.fox;
    const fd = PPLUS_STAGES.find((s) => s.name === "Final Destination")!;
    const move = PPLUS_MOVES.marth.fsmash!;
    const from = pplusKillPercent(move, fox, fd)!;
    expect(from).toBeGreaterThan(40);
    expect(from).toBeLessThan(120);
    const at = (pct: number) => { const l = pplusLaunch(move, pct, fox); return fly(l.kb, l.angle, fox, 0, fd).ko; };
    expect(at(from)).not.toBeNull();
    expect(at(from - 1)).toBeNull();
    // The best DI can only help.
    expect(pplusKillPercent(move, fox, fd, true, from)!).toBeGreaterThanOrEqual(from);
  });

  it("asks questions whose answer matches the flight shown, on both modes", () => {
    for (const hard of [false, true]) {
      const rand = seeded(hard ? 7 : 3);
      for (let i = 0; i < 40; i++) {
        const q = newPplusKillQuestion(rand, hard);
        expect(q.game).toBe("pplus");
        expect(q.flight.ko !== null).toBe(q.kills);
        expect(q.kills).toBe(q.percent >= q.killsFrom);
        expect(q.diFrom).toBeGreaterThanOrEqual(q.noDiFrom);
        expect(pplusAskable(PPLUS_MOVES[q.attacker][q.move as keyof (typeof PPLUS_MOVES)[string]]!)).toBe(true);
        expect(PPLUS_FIGHTERS[q.victim]).toBeDefined();
      }
    }
  });
});
