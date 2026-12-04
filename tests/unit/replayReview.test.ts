import { describe, expect, it } from "vitest";
import { clipSummary, decodeClip, encodeClip, MAX_CLIP_FRAMES, packClip, sliceWatch, unpackClip } from "@/lib/replayClip";
import { actionLabel } from "@/lib/replayDraw";
import { clipAround, clipRange, damageLines, gameTime, jumpTo, keepMoment, LEAD_IN, notesKey, readNotes } from "@/lib/replayReview";
import { clockText, type ReplayEvent, type Track, type Watch } from "@/lib/replayWatch";

function track(port: number, n: number, over: Partial<Track> = {}): Track {
  const t: Track = {
    port, name: `P${port}`, code: null, follower: false, team: null, character: port === 1 ? 2 : 19, costume: 0,
    kind: new Uint8Array(n).fill(port === 1 ? 1 : 7), x: Float32Array.from({ length: n }, (_, i) => i * 0.5 - 40), y: new Float32Array(n),
    facing: new Int8Array(n).fill(1), state: new Uint16Array(n).fill(14), counter: Float32Array.from({ length: n }, (_, i) => (i % 40) - 1),
    percent: Float32Array.from({ length: n }, (_, i) => i / 10), stocks: new Uint8Array(n).fill(4), shield: new Float32Array(n).fill(60),
    present: new Uint8Array(n).fill(1), jx: new Int8Array(n).fill(-100), jy: new Int8Array(n).fill(50), cx: new Int8Array(n), cy: new Int8Array(n),
    trig: new Uint8Array(n).fill(30), btn: new Uint16Array(n).fill(0x100), hitlag: new Uint8Array(n), hurt: new Uint8Array(n), lc: new Uint8Array(n), launch: new Float32Array(n),
  };
  return { ...t, ...over };
}

const punish = (start: number, end: number, attacker: number, killed = false): Extract<ReplayEvent, { kind: "punish" }> => ({ kind: "punish", start, end, attacker, victim: attacker === 1 ? 2 : 1, damage: 40, moves: 4, killed, opening: "neutral-win" });

function watch(n = 3000): Watch {
  return {
    stageId: 32, stage: "fd", stageName: "Final Destination", firstFrame: -123, frames: n, tracks: [track(1, n), track(2, n)],
    items: Array.from({ length: n }, (_, i) => (i % 100 === 0 ? [{ type: 54, x: 10.5, y: 20.25, vx: -3.5, vy: 0, charge: 0 }] : [])), clockStart: 480,
    events: [punish(500, 600, 1), { kind: "stock", at: 610, port: 2 }, punish(900, 950, 2), punish(2000, 2100, 1, true)],
  };
}

describe("replay clips (round 1043)", () => {
  it("cuts a stretch of a replay, with its moments moved to the clip's own frames", () => {
    const c = sliceWatch(watch(), 450, 1000);
    expect(c.frames).toBe(551);
    expect(c.firstFrame).toBe(-123 + 450);
    expect(c.tracks[0].x[0]).toBeCloseTo(watch().tracks[0].x[450]);
    expect(c.items.length).toBe(551);
    expect(c.events.map((e) => (e.kind === "punish" ? [e.start, e.end] : [e.at]))).toEqual([[50, 150], [160], [450, 500]]);
  });

  it("packs and unpacks a clip, close to the replay's own numbers", async () => {
    const c = sliceWatch(watch(), 100, 100 + MAX_CLIP_FRAMES - 1);
    const back = await decodeClip(await encodeClip(c));
    expect(back.frames).toBe(MAX_CLIP_FRAMES);
    expect(back.clockStart).toBe(480);
    expect(back.stage).toBe("fd");
    for (const k of ["x", "y", "percent", "shield", "counter"] as const) {
      for (let i = 0; i < c.frames; i += 97) expect(Math.abs(back.tracks[0][k][i] - c.tracks[0][k][i])).toBeLessThan(0.13);
    }
    expect([...back.tracks[1].kind.slice(0, 3)]).toEqual([7, 7, 7]);
    expect(back.tracks[0].counter[20]).toBe(-1); // frame 120 of the replay
    expect(back.tracks[0].btn[5]).toBe(0x100);
    expect(back.tracks[0].jx[5]).toBe(-100);
    expect(back.items[0]).toEqual([{ type: 54, x: 10.5, y: 20.25, vx: -3.5, vy: 0, charge: 0 }]);
    expect(back.events.length).toBe(c.events.length);
  });

  it("refuses what isn't a clip", async () => {
    await expect(decodeClip("not a clip!")).rejects.toThrow();
    await expect(decodeClip("H4sIAAAAAAAAA0tMSgYAoJ94DwQAAAA=")).rejects.toThrow();
    const bytes = packClip(sliceWatch(watch(), 0, 100));
    expect(() => unpackClip(bytes.subarray(0, bytes.length - 3))).toThrow();
    const long = { ...watch(), frames: MAX_CLIP_FRAMES + 1 };
    expect(() => unpackClip(packClip(sliceWatch(long, 0, MAX_CLIP_FRAMES)))).toThrow();
  });

  it("sums a clip up for its card", () => {
    const s = clipSummary(sliceWatch(watch(), 0, 599));
    expect(s).toEqual({ stage: "Final Destination", seconds: 10, players: [{ port: 1, name: "P1", kind: 1, colour: 0 }, { port: 2, name: "P2", kind: 7, colour: 1 }] });
  });
});

describe("replay review tools (round 1043)", () => {
  const ev = watch().events;
  it("jumps to the next and previous punish, with a lead-in", () => {
    expect(jumpTo(ev, 0, 1)).toBe(500 - LEAD_IN);
    expect(jumpTo(ev, 500 - LEAD_IN, 1)).toBe(900 - LEAD_IN);
    expect(jumpTo(ev, 2500, -1)).toBe(2000 - LEAD_IN);
    expect(jumpTo(ev, 2000 - LEAD_IN, -1)).toBe(900 - LEAD_IN);
    expect(jumpTo(ev, 2500, 1)).toBeNull();
    expect(jumpTo(ev, 0, 1, { port: 2, killsOnly: false })).toBe(900 - LEAD_IN);
    expect(jumpTo(ev, 0, 1, { port: null, killsOnly: true })).toBe(2000 - LEAD_IN);
  });

  it("filters moments by player and kills", () => {
    expect(ev.filter((e) => keepMoment(e, { port: 1, killsOnly: false })).length).toBe(3); // their punishes and P2's lost stock
    expect(ev.filter((e) => keepMoment(e, { port: null, killsOnly: true })).length).toBe(1);
  });

  it("makes a clip round a punish, and checks marked clips", () => {
    expect(clipAround(punish(500, 600, 1), 3000)).toEqual([455, 660]);
    expect(clipAround(punish(100, 3000, 1), 3000)).toEqual([55, 55 + MAX_CLIP_FRAMES - 1]);
    expect(clipRange(900, 300)).toEqual({ range: [300, 900] });
    expect(clipRange(null, 300)).toEqual({ problem: "missing" });
    expect(clipRange(300, 310)).toEqual({ problem: "short" });
    expect(clipRange(0, MAX_CLIP_FRAMES + 5)).toEqual({ problem: "long" });
  });

  it("shows game time and the clock", () => {
    expect(gameTime(123, -123)).toBe("0:00");
    expect(gameTime(123 + 3900, -123)).toBe("1:05");
    expect(gameTime(123 + 3915, -123, true)).toBe("1:05.25");
    expect(clockText(480, -50)).toBe("8:00");
    expect(clockText(480, 60)).toBe("7:59");
    expect(clockText(null, 60)).toBeNull();
  });

  it("draws damage lines that break at a lost stock", () => {
    const t = track(1, 200, { present: Uint8Array.from({ length: 200 }, (_, i) => (i >= 100 && i < 120 ? 0 : 1)) });
    const lines = damageLines(t, 200, 40);
    expect(lines.length).toBe(2);
    expect(lines[0][0]).toEqual([0, 40]);
  });

  it("keeps notes per replay, cleaned", () => {
    expect(notesKey(watch())).toContain("replay.notes.32.-123.3000.");
    expect(readNotes('[{"frame":90,"text":"late tech"},{"frame":10.6,"text":"wavedash"},{"frame":"x","text":"no"},{"frame":5,"text":"  "}]')).toEqual([
      { frame: 10, text: "wavedash" },
      { frame: 90, text: "late tech" },
    ]);
    expect(readNotes("oops")).toEqual([]);
  });

  it("names what a character is doing the way players say it", () => {
    expect(actionLabel("AttackAirF")).toBe("Fair");
    expect(actionLabel("SpecialAirHi")).toBe("Up B");
    expect(actionLabel("EscapeAir")).toBe("Air dodge");
    expect(actionLabel("Wait1")).toBe("Standing");
    expect(actionLabel("LandingAirN")).toBe("Landing lag");
    expect(actionLabel("SomethingNew")).toBe("Something New");
    expect(actionLabel(null)).toBeNull();
  });
});

import { shieldAlpha, shieldPress, shieldRadius } from "@/lib/replayFigures";

describe("shields as the game sizes them (round 1049, ftCo_Guard.c)", () => {
  it("counts a digital press as full, and the analog trigger past its 0.3 dead zone", () => {
    expect(shieldPress(0.2, true)).toBe(1);
    expect(shieldPress(0.2, false)).toBe(0);
    expect(shieldPress(0.65, false)).toBeCloseTo(0.5);
    expect(shieldPress(1, false)).toBe(1);
  });

  it("makes a light shield bigger and fainter than a hard one, and shrinks with health", () => {
    const fox = 1;
    const hard = shieldRadius(fox, 60, 1);
    const light = shieldRadius(fox, 60, 0);
    expect(hard).toBeCloseTo(14.375 / 2); // a full-health hard shield: half the shield size, as drawn before
    expect(light / hard).toBeCloseTo(1 / 0.575);
    expect(shieldRadius(fox, 0, 1)).toBeCloseTo(0.15 * 14.375 * 0.87);
    expect(shieldAlpha(1)).toBe(1);
    expect(shieldAlpha(0)).toBeCloseTo(64 / 255);
    expect(shieldRadius(14, 10, 0)).toBe(shieldRadius(14, 60, 1)); // Yoshi's egg doesn't change
  });
});

describe("Fountain of Dreams' moving platforms (round 1051)", () => {
  it("keeps the side platforms' heights through cutting and packing a clip", () => {
    const n = 600;
    const left = new Float32Array(n).fill(20);
    const right = new Float32Array(n).fill(28);
    for (let i = 200; i < n; i++) left[i] = 20 - (i - 200) * 0.05;
    for (let i = 300; i < n; i++) right[i] = 28 + (i - 300) * 0.02;
    const w: Watch = { ...watch(n), stageId: 2, stage: "fountain", fod: { left, right } };
    const c = sliceWatch(w, 150, 450);
    expect(c.fod?.left.length).toBe(301);
    expect(c.fod?.left[0]).toBe(20);
    expect(c.fod?.left[100]).toBeCloseTo(left[250]);
    const back = unpackClip(packClip(c));
    expect(back.fod?.left.length).toBe(back.frames);
    for (const i of [0, 49, 50, 120, 300]) {
      expect(back.fod!.left[i]).toBeCloseTo(c.fod!.left[i], 1);
      expect(back.fod!.right[i]).toBeCloseTo(c.fod!.right[i], 1);
    }
  });

  it("leaves other stages without platform heights", () => {
    expect(unpackClip(packClip(sliceWatch(watch(400), 0, 200))).fod).toBeNull();
  });
});

import { figureFrame, shieldShift, shieldTilt, type ReplayFigures } from "@/lib/replayFigures";

describe("shield tilt (round 1053)", () => {
  const run = (n: number, x: number, y: number, facing = 1) => ({
    jx: new Int8Array(n + 2).fill(x), jy: new Int8Array(n + 2).fill(y), facing: new Int8Array(n + 2).fill(facing),
    state: Uint16Array.from({ length: n + 2 }, (_, i) => (i < 2 ? 14 : i < 9 ? 178 : 179)),
  });

  it("moves halfway to the stick each frame from no tilt when the shield goes up", () => {
    const r = run(30, 0, 100);
    const first = shieldTilt(r.jx, r.jy, r.facing, r.state, 2)!;
    expect(first.deg).toBeCloseTo(45);
    expect(first.mag).toBeCloseTo(0.5);
    const held = shieldTilt(r.jx, r.jy, r.facing, r.state, 30)!;
    expect(held.deg).toBeCloseTo(90, 1);
    expect(held.mag).toBeCloseTo(1, 3);
    expect(shieldTilt(r.jx, r.jy, r.facing, r.state, 1)).toBeNull();
  });

  it("measures the angle from where the character faces", () => {
    const back = run(30, -100, 0, 1);
    const front = run(30, -100, 0, -1);
    expect(shieldTilt(back.jx, back.jy, back.facing, back.state, 30)!.deg).toBeCloseTo(180, 0);
    expect(shieldTilt(front.jx, front.jy, front.facing, front.state, 30)!.deg).toBeLessThan(1);
  });

  it("goes the short way round (down-forward from forward)", () => {
    const r = run(30, 70, -70);
    expect(shieldTilt(r.jx, r.jy, r.facing, r.state, 30)!.deg).toBeCloseTo(315, 0);
  });

  it("moves Fox's bubble up by his reach and leaves Link's where it is", () => {
    const up = { deg: 90, mag: 1 };
    const [x, y] = shieldShift(1, up);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(5.76);
    expect(shieldShift(6, up)).toEqual([0, 0]);
    expect(shieldShift(1, null)).toEqual([0, 0]);
  });

  it("draws a held shield by its tilt: Guard's frame for a big tilt, GuardOn's last for a small one", () => {
    const names: (string | null)[] = [];
    names[178] = "GuardOn";
    names[179] = "Guard";
    const f = { names, states: { GuardOn: Array(8).fill([]), Guard: Array(370).fill([]) } } as unknown as ReplayFigures;
    expect(figureFrame(f, 179, 200, { deg: 270, mag: 1 })).toEqual({ anim: "Guard", frame: 280 });
    expect(figureFrame(f, 179, 200, { deg: 270, mag: 0.2 })).toEqual({ anim: "GuardOn", frame: 8 });
    expect(figureFrame(f, 179, 200)).toEqual({ anim: "Guard", frame: 201 });
  });
});
