// Fighters facing left (round 1667): Melee turns a fighter round, it doesn't mirror them, so the painted files hold each
// pose from that side too ("<state><"), and everything drawn mirrored uses those.
import fs from "node:fs";
import zlib from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { mirrorState, type Outlines } from "@/lib/outlines";
import { replayPicturesIn } from "@/lib/replayDraw";
import { decodeFigures, replaySheets, type ReplayFigures } from "@/lib/replayFigures";

const asked: number[] = [];
let ready = true;
vi.mock("@/lib/outlines", async (real) => ({ ...(await real<typeof import("@/lib/outlines")>()), sheetsIn: (_: unknown, which: Iterable<number>) => (asked.push(...which), ready) }));

const pic = (sheet: number) => [sheet, 0, 0, 10, 10, 0, 0];
const track = (facing: number[]) => ({ kind: facing.map(() => 1), state: facing.map(() => 14), counter: facing.map((_, i) => i), present: facing.map(() => 1), x: facing.map(() => 0), y: facing.map(() => 0), jx: facing.map(() => 0), jy: facing.map(() => 0), facing });
const names = Array.from({ length: 20 }, (_, i) => (i === 14 ? "Wait1" : null));

describe("fighters facing left", () => {
  it("uses the pictures from that side when there are some", () => {
    const both = { unit: 4, states: {}, sprites: { cells: 8, sheets: [], frames: { Wait: [pic(0)], "Wait<": [pic(1)], Fall: [pic(0)] } } } as Outlines;
    expect(mirrorState(both, "Wait", true)).toBe("Wait<");
    expect(mirrorState(both, "Wait", false)).toBe("Wait");
    expect(mirrorState(both, "Fall", true)).toBe("Fall");
    expect(mirrorState(null, "Wait", true)).toBe("Wait");
  });

  it("downloads only the sheets for the way a replay's fighters face", () => {
    const figs = { unit: 4, names, states: { Wait1: [[], [], []] }, sprites: { cells: 4, sheets: ["a", "b"], frames: { Wait1: [pic(0), pic(0), pic(0)], "Wait1<": [pic(1), pic(1), pic(1)] } } } as unknown as ReplayFigures;
    expect([...replaySheets([track([1, 1, 1])], figs, 1)]).toEqual([0]);
    expect([...replaySheets([track([-1, -1, -1])], figs, 1)]).toEqual([1]);
    expect([...replaySheets([track([1, -1, 1])], figs, 1)]).toEqual([0, 1]);
  });

  it("starts a replay once those are in, without waiting for the other side's", () => {
    const figs = { unit: 4, names, states: { Wait1: [[], [], []] }, sprites: { cells: 4, sheets: ["a", "b"], frames: { Wait1: [pic(0), pic(0), pic(0)], "Wait1<": [pic(1), pic(1), pic(1)] } } } as unknown as ReplayFigures;
    const watch = { frames: 3, tracks: [{ ...track([-1, -1, -1]), port: 1, costume: 0 }] } as unknown as Parameters<typeof replayPicturesIn>[0];
    expect(replayPicturesIn(watch, { 1: figs }, 0, 2)).toBe(true);
    expect(asked).toEqual([1]);
    // Every one missing is asked for at once, not just the first.
    ready = false;
    asked.length = 0;
    const both = { ...figs, sprites: { ...figs.sprites!, frames: { Wait1: [pic(0), pic(0), pic(2)] } } } as ReplayFigures;
    const right = { frames: 3, tracks: [{ ...track([1, 1, 1]), port: 1, costume: 0 }] } as unknown as Parameters<typeof replayPicturesIn>[0];
    expect(replayPicturesIn(right, { 1: both }, 0, 2)).toBe(false);
    expect(asked).toEqual([0, 2]);
  });

  const dir = "public/outlines/melee/replay";
  const bins = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith(".bin")) : [];
  it.skipIf(!bins.length)("has every replay pose from both sides, on sheets that are there", () => {
    expect(bins).toHaveLength(26);
    for (const bin of bins) {
      const raw = zlib.gunzipSync(fs.readFileSync(`${dir}/${bin}`));
      const { cells, sheets, size, far, frames } = decodeFigures(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length) as ArrayBuffer).sprites!;
      expect(cells).toBe(4);
      const there = new Set(fs.readdirSync(`${dir}/${bin.slice(0, -4)}`).map((n) => `${bin.slice(0, -4)}/${n}`));
      expect(sheets.filter((s) => !there.has(s.split("?")[0])), bin).toEqual([]);
      expect(there.size, bin).toBe(sheets.length);
      const wrong: string[] = [];
      for (const [state, list] of Object.entries(frames)) {
        if (state.endsWith("<")) continue;
        const left = frames[`${state}<`];
        if (left?.length !== list.length) wrong.push(state);
        else
          list.forEach((at, i) => {
            const l = left[i];
            if (!at !== !l) wrong.push(`${state} ${i}`);
            // The same shape from either side: what a mirrored picture shows is as wide and tall.
            else if (at && l && (at[0] >= far! || l[0] < far! || Math.abs(at[3] - l[3]) > 1 || Math.abs(at[4] - l[4]) > 1 || at[1] + at[3] > size! || at[2] + at[4] > size!)) wrong.push(`${state} ${i}`);
          });
      }
      expect(wrong, bin).toEqual([]);
    }
  });
});
