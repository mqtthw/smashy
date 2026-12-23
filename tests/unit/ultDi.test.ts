import { describe, expect, it } from "vitest";
import { dealUltHit, resolveUltHit, ultDiBand, ultHeard, ULT_DI_WHO } from "@/lib/ultDi";
import { ULT_MOVES } from "@/lib/ultimateKill.data";

const seeded = (n: number) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;

describe("Ultimate DI survival", () => {
  it("deals hits that kill with no DI and are survived with the best DI", { timeout: 60_000 }, () => {
    const rand = seeded(7);
    for (const victim of ULT_DI_WHO)
      for (let level = 0; level < 12; level += 3) {
        const hit = dealUltHit(rand, victim, level);
        const s = resolveUltHit(hit, victim, { x: 0, y: 0 });
        expect(s.none.ko, `${hit.attacker} ${hit.key} on ${victim} at ${hit.percent}`).not.toBeNull();
        expect(s.best.flight.ko).toBeNull();
      }
  });
  it("deals Pac-Man's ghost smashes (left out in round 1475, drawn since round 1483)", () => {
    expect(ULT_DI_WHO).toContain("pac-man");
    const rand = seeded(11);
    const seen = new Set<string>();
    for (let i = 0; i < 400 && !seen.size; i++) {
      const hit = dealUltHit(rand, "mario", i % 12);
      if (hit.attacker === "pac-man") seen.add(hit.key);
    }
    expect(seen.size).toBeGreaterThan(0);
  }, 20000);
  it("finds a band for most moves", () => {
    expect(ultDiBand(ULT_MOVES.fox.usmash!, "mario")).not.toBeNull();
  });
  it("reads sticks as the calculator does", () => {
    expect(ultHeard({ x: 1, y: 0 }, false)).toEqual({ x: 1, y: 0 });
    const d = ultHeard({ x: 1, y: 1 }, false);
    expect(d.x).toBeCloseTo(0.754, 2);
    expect(ultHeard({ x: 0.1, y: 0 }, true)).toEqual({ x: 0, y: 0 });
    expect(ultHeard({ x: 2, y: 0 }, true)).toEqual({ x: 1, y: 0 });
  });
});
