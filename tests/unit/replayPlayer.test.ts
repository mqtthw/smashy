// The replay player (round 1040): reading the figures files, picking a frame for an action state, and the camera.
import fs from "node:fs";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { REPLAY_CHARACTERS, decodeFigures, figureFrame } from "@/lib/replayFigures";
import { WATCH_STAGES, cameraBox } from "@/lib/replayWatch";
import { STAGES } from "@/lib/diSurvival";

/** A figures file in build-replay.mjs's layout: frames as loops/lines of absolute points. */
function pack(head: object, frames: { loops: number[][]; lines: number[][] }[]) {
  const parts: number[] = [];
  const bytes: Buffer[] = [];
  const flush = () => {
    if (parts.length) bytes.push(Buffer.from(Int8Array.from(parts).buffer));
    parts.length = 0;
  };
  const u8 = (v: number) => {
    flush();
    bytes.push(Buffer.from([v]));
  };
  const i16 = (v: number) => {
    flush();
    const b = Buffer.alloc(2);
    b.writeInt16LE(v);
    bytes.push(b);
  };
  const run = (flat: number[]) => {
    flush();
    const b = Buffer.alloc(2);
    b.writeUInt16LE(flat.length / 2);
    bytes.push(b);
    i16(flat[0]);
    i16(flat[1]);
    for (let k = 2; k < flat.length; k += 2) {
      const dx = flat[k] - flat[k - 2];
      const dy = flat[k + 1] - flat[k - 1];
      if (Math.abs(dx) < 128 && Math.abs(dy) < 128 && dx !== -128) parts.push(dx, dy);
      else {
        parts.push(-128);
        i16(dx);
        i16(dy);
      }
    }
  };
  for (const f of frames) {
    u8(f.loops.length);
    f.loops.forEach(run);
    u8(f.lines.length);
    f.lines.forEach(run);
  }
  flush();
  const h = Buffer.from(JSON.stringify(head));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(h.length);
  const all = Buffer.concat([len, h, ...bytes]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}

describe("replay figures", () => {
  const buf = pack({ v: 1, unit: 4, kind: 1, names: ["Wait1", "Dash"], frames: [2, 1], map: [-1, 0, 1, 0] }, [
    { loops: [[0, 0, 10, 0, 10, -40]], lines: [] },
    { loops: [[1, 1, 300, 1, 2, -200]], lines: [[5, 5, 6, -6]] },
    { loops: [], lines: [] },
  ]);
  const f = decodeFigures(buf);

  it("reads frames as the trainers' outlines: first point whole, then steps (big steps too)", () => {
    expect(f.unit).toBe(4);
    expect(f.states.Wait1[0]).toEqual([[0, 0, 10, 0, 0, -40]]);
    expect(f.states.Wait1[1]).toEqual([[1, 1, 299, 0, -298, -201]]);
    expect(f.lines!.Wait1[1]).toEqual([[5, 5, 1, -11]]);
    expect(f.states.Dash).toEqual([[]]);
  });

  it("maps each action state to its animation", () => {
    expect(f.names).toEqual([null, "Wait1", "Dash", "Wait1"]);
    expect(figureFrame(f, 0, 0)).toBeNull();
    expect(figureFrame(f, 1, 0)).toEqual({ anim: "Wait1", frame: 1 });
    expect(figureFrame(f, 3, 1.5)).toEqual({ anim: "Wait1", frame: 2 });
    // Past a kept-short animation's end: its last frame.
    expect(figureFrame(f, 1, 99)).toEqual({ anim: "Wait1", frame: 2 });
    expect(figureFrame(null, 1, 0)).toBeNull();
    expect(figureFrame(f, 400, 0)).toBeNull();
  });

  it("names every internal character number Slippi records", () => {
    expect(REPLAY_CHARACTERS).toHaveLength(27);
    expect(REPLAY_CHARACTERS[1]).toBe("fox");
    expect(REPLAY_CHARACTERS[18]).toBe("marth");
    expect(REPLAY_CHARACTERS[22]).toBe("falco");
  });

  // The built files (left out of the public copy: skipped when absent).
  const fox = "public/outlines/melee/replay/fox.bin";
  it.skipIf(!fs.existsSync(fox))("has Fox's every move, standing and shine included", () => {
    const raw = zlib.gunzipSync(fs.readFileSync(fox));
    const figs = decodeFigures(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
    expect(figs.names[14]).toBe("Wait1"); // Wait
    expect(figs.names[44]).toBe("Attack11"); // jab
    expect(figs.names[360]).toBe("SpecialLwStart"); // shine
    expect(figs.states.Wait1.length).toBeGreaterThan(30);
    expect(figs.states.Wait1.every((fr) => fr.length > 0)).toBe(true);
    // Round 1042: a painted picture for every frame (every second one painted, shown for two), on sheets that are there.
    const pics = figs.sprites!;
    expect(pics.frames.Wait1).toHaveLength(figs.states.Wait1.length);
    expect(pics.frames.Wait1.every((at) => at !== 0)).toBe(true);
    for (const sheet of pics.sheets) expect(fs.existsSync(`public/outlines/melee/replay/${sheet}`)).toBe(true);
  });
});

describe("replay camera", () => {
  it("frames everyone with room around them, in the canvas's shape", () => {
    const c = cameraBox([[-20, 0], [40, 10]], 1.6, STAGES.fd);
    expect(c.cx).toBeCloseTo(10);
    expect(c.w).toBeGreaterThanOrEqual(120);
    expect(c.w / 1.6).toBeGreaterThanOrEqual(10 + 35 + 15);
  });

  it("stays inside the blast lines", () => {
    const c = cameraBox([[240, 0]], 1.6, STAGES.fd);
    expect(c.cx + c.w / 2).toBeLessThanOrEqual(STAGES.fd.right + 1e-9);
    const all = cameraBox([[-240, 0], [240, 0]], 1.6, STAGES.fd);
    expect(all.w).toBe(STAGES.fd.right - STAGES.fd.left);
  });

  it("knows the six stages it draws", () => {
    expect(Object.values(WATCH_STAGES).sort()).toEqual(["battlefield", "dreamland", "fd", "fountain", "stadium", "yoshis"]);
    for (const k of Object.values(WATCH_STAGES)) expect(STAGES[k as keyof typeof STAGES]).toBeTruthy();
  });
});
