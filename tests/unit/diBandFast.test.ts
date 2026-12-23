import { describe, expect, it } from "vitest";
import { DI_MOVES, DI_VICTIMS, NO_STICK, STAGES, STAGE_KEYS, diBand, resolveHit, type DiRound, type Stage, type Victim } from "@/lib/diSurvival";

// The faster diBand (round 1087) must pick exactly the same percents as asking resolveHit at each percent, as before.
function slowBand(round: DiRound, victim: Victim, stage: Stage) {
  let kill = -1;
  for (let pct = 0; pct <= 300; pct++) {
    const r = resolveHit(round.move, pct, victim, round.x0, round.facing, NO_STICK, stage);
    if (kill < 0 && r.none.ko) kill = pct;
    if (kill >= 0 && r.best.flight.ko) return pct - 1 >= kill ? { kill, max: pct - 1 } : null;
  }
  return null;
}

describe("diBand (round 1087)", () => {
  it("gives the same band as before for moves, spots, sides, victims and stages", { timeout: 60_000 }, () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 160; i++) {
      const stage = STAGES[STAGE_KEYS[Math.floor(rand() * STAGE_KEYS.length)]];
      const victim = DI_VICTIMS[Math.floor(rand() * DI_VICTIMS.length)];
      const round: DiRound = { move: DI_MOVES[Math.floor(rand() * DI_MOVES.length)], x0: Math.round(([-2, -1, 0, 1, 2][Math.floor(rand() * 5)] * stage.edge * 0.7) / 2), facing: rand() < 0.5 ? 1 : -1 };
      expect(diBand(round, victim, stage)).toEqual(slowBand(round, victim, stage));
    }
  });
});
