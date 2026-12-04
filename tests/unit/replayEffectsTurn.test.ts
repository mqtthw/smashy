// The angle Fox's and Falco's up-B is turned by in the replay player (round 1131): the game keeps it as the angle of
// flight measured the way the fighter faces, so the body and the fire are turned the same for left and right.
import { describe, expect, it } from "vitest";
import { flightAngle } from "@/lib/replayEffects";

describe("the flight angle of a move that turns with the fighter", () => {
  it("is 0 straight ahead and a quarter turn straight up, whichever way they face", () => {
    expect(flightAngle(1, 3, 0)).toBeCloseTo(0);
    expect(flightAngle(-1, -3, 0)).toBeCloseTo(0);
    expect(flightAngle(1, 0, 3)).toBeCloseTo(Math.PI / 2);
    expect(flightAngle(-1, 0, 3)).toBeCloseTo(Math.PI / 2);
  });
  it("is the same for a flight up and to the left as for its mirror up and to the right", () => {
    expect(flightAngle(-1, -2, 2)).toBeCloseTo(flightAngle(1, 2, 2));
    expect(flightAngle(1, 2, -2)).toBeCloseTo(-Math.PI / 4);
  });
});
