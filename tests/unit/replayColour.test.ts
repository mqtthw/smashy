import { describe, expect, it } from "vitest";
import { COLOUR_ANIMS, SPELLS } from "@/lib/colourAnims.data";
import { colourAt, colourFrames, type ColourTrack } from "@/lib/replayColour";
import { platformAge } from "@/lib/replayPlatform";

/** A track from runs of [state, frames, hurt] (the counter counts up through runs of the same state). */
function track(runs: [number, number, number][]): ColourTrack {
  const n = runs.reduce((a, r) => a + r[1], 0);
  const t = { present: new Uint8Array(n).fill(1), state: new Uint16Array(n), counter: new Float32Array(n), hurt: new Uint8Array(n) };
  let i = 0;
  let k0 = 0;
  for (const [state, len, hurt] of runs) {
    if (i === 0 || t.state[i - 1] !== state) k0 = 0;
    for (let k = 0; k < len; k++, i++) {
      t.state[i] = state;
      t.counter[i] = k0++;
      t.hurt[i] = hurt;
    }
  }
  return t;
}

describe("the game's colour animations (read from the disc)", () => {
  it("has the respawn and ledge spell lengths from PlCo.dat", () => {
    expect(SPELLS).toEqual({ respawn: 120, ledge: 30, throw: 8, wallTech: 14, bounce: 15 });
  });
  it("flashes white then a warm fade then nothing, every 11 frames, for a timed spell (9)", () => {
    const a = COLOUR_ANIMS[9];
    expect(a.loop).toBe(true);
    expect(a.frames).toHaveLength(11);
    expect(a.frames[0]).toEqual([255, 255, 255, 128]);
    expect(a.frames[6]).toEqual([255, 200, 160, 30]);
    expect(a.frames.slice(7)).toEqual([null, null, null, null]);
    expect(colourAt(9, 11)).toEqual(colourAt(9, 0));
  });
  it("ends the tech flash after two frames", () => {
    expect(colourAt(120, 1)).toEqual([255, 255, 255, 120]);
    expect(colourAt(120, 2)).toBeNull();
  });
});

describe("colourFrames", () => {
  it("pulses on the respawn platform, then the respawn spell from the first frame off it", () => {
    // Off the platform the replay says invincible for exactly the spell's 120 frames (as in Matthew's replays).
    const t = track([[12, 30, 0], [13, 20, 0], [29, 120, 1], [14, 10, 0]]);
    const { anim, age } = colourFrames(t);
    expect(anim[0]).toBe(10);
    expect(anim[49]).toBe(10);
    expect(age[49]).toBe(49); // Rebirth to RebirthWait keeps the same pulse going
    expect(anim[50]).toBe(9);
    expect(age[50]).toBe(0);
    expect(anim[50 + SPELLS.respawn - 1]).toBe(9);
    expect(anim[50 + SPELLS.respawn]).toBe(0);
    expect(anim[175]).toBe(0);
  });

  it("shows the move's own intangibility (2) during a roll, and nothing before or after", () => {
    // A roll: 4 hittable frames, 15 intangible ones in the same state, then standing.
    const t = track([[14, 5, 0], [233, 4, 0], [233, 15, 2], [14, 5, 0]]);
    const { anim, age } = colourFrames(t);
    expect(anim[8]).toBe(0);
    expect(anim[9]).toBe(2);
    expect(age[9]).toBe(0);
    expect(age[15]).toBe(6);
    expect(anim[24]).toBe(0);
  });

  it("goes from the ledge grab's own intangibility to the ledge spell on CliffWait", () => {
    const t = track([[252, 7, 2], [253, 40, 2]]);
    const { anim, age } = colourFrames(t);
    expect(anim[0]).toBe(2);
    expect(anim[6]).toBe(2);
    expect(anim[7]).toBe(9);
    expect(age[7]).toBe(0);
    expect(anim[7 + SPELLS.ledge - 1]).toBe(9);
    // Past the spell the replay still says intangible: the move's own setting shows again.
    expect(anim[7 + SPELLS.ledge]).toBe(2);
  });

  it("lets a roll during the respawn spell show its own colour, then starts the spell's colour again", () => {
    const t = track([[13, 5, 0], [29, 10, 1], [233, 12, 2], [14, 20, 1]]);
    const { anim, age } = colourFrames(t);
    expect(anim[5]).toBe(9);
    expect(anim[15]).toBe(2);
    expect(age[15]).toBe(0);
    expect(anim[27]).toBe(9);
    expect(age[27]).toBe(0);
  });

  it("flashes on a tech in place only where nothing in the first slot shows", () => {
    expect(colourFrames(track([[90, 5, 0], [199, 10, 0]])).anim.slice(5, 8)).toEqual(new Uint8Array([120, 120, 0]));
    expect(colourFrames(track([[90, 5, 0], [199, 10, 2]])).anim[5]).toBe(2);
  });

  it("clears everything while the fighter is out of the game", () => {
    const t = track([[29, 10, 1], [29, 10, 0]]);
    t.present[3] = 0;
    expect(colourFrames(t).anim[3]).toBe(0);
  });
});

describe("platformAge", () => {
  it("counts frames since the fighter appeared on the platform", () => {
    const states = [4, 4, 12, 12, 13, 13, 29];
    const present = [1, 1, 1, 1, 1, 1, 1];
    expect(platformAge(states, present, 2)).toBe(0);
    expect(platformAge(states, present, 5)).toBe(3);
  });
});
