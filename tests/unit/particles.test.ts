import { describe, expect, it } from "vitest";
import { KIND, billboardQuad, createRandom, createSystem } from "../../tools/melee-disc/particles.mjs";

// The port of HAL's particle engine (tools/melee-disc/particles.mjs) against small hand-made programs, one opcode
// family at a time, worked out by hand from the decompilation's particle.c and generator.c.

/** A big-endian f32's four bytes. */
const f32 = (v: number) => {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setFloat32(0, v, false);
  return [...b];
};

/** A program (HSD_PSCmdList) with its bytecode; the rest zero unless given. */
const prog = (bytes: number[], over: Record<string, number> = {}) => ({
  type: 0,
  texGroup: 0,
  genLife: 0,
  life: 100,
  kind: 0,
  grav: 0,
  fric: 1,
  vx: 0,
  vy: 0,
  vz: 0,
  radius: 0,
  angle: 0,
  random: 0,
  size: 1,
  param1: 0,
  param2: 0,
  param3: 0,
  ...over,
  bytes: new Uint8Array(bytes),
});

/** Bank 0 with these programs (ids 0, 1, ...) and one texture group with two textures. */
const bankOf = (...programs: ReturnType<typeof prog>[]) => ({
  num: 0,
  programs,
  texGroups: [{ num: 2, palflag: 0, textures: [new Uint8Array(4), new Uint8Array(4)] }],
});

/** A system with one particle running `bytes` (as psGenerateParticle0 makes it, interpreted once). */
function oneParticle(bytes: number[], { size = 1, life = 100, kind = 0 } = {}) {
  const sys = createSystem({ banks: [bankOf(prog(bytes))] });
  const pp = sys.psGenerateParticle0(null, 0, 0, kind, 0, new Uint8Array(bytes), life, 0, 0, 0, 0, 0, 0, 0, size, 0, 1, null, 1);
  return { sys, pp };
}

describe("HSD_Randf", () => {
  it("is random.c's LCG from seed 1", () => {
    const r = createRandom(1);
    // seed = seed * 214013 + 2531011 (mod 2^32), worked in exact integers
    let s = 1;
    for (let i = 0; i < 5; i++) {
      s = Number((BigInt(s) * BigInt(214013) + BigInt(2531011)) % BigInt(2 ** 32));
      expect(r.randf()).toBe(Math.floor(s / 65536) / 65536);
    }
    expect(createRandom(1).randf()).toBe(41 / 65536);
  });
});

describe("particle programs", () => {
  it("waits: a low opcode's count (5 bits, or 13 with 0x20) holds the program that many frames", () => {
    // wait 3, set pos.x = 5, wait 1, end
    const { sys, pp } = oneParticle([0x03, 0x81, ...f32(5), 0x01, 0xff]);
    expect(pp.cmdWait).toBe(3);
    sys.step();
    sys.step();
    expect(pp.pos.x).toBe(0);
    sys.step();
    expect(pp.pos.x).toBe(5);
    sys.step(); // end: life 1, gone this frame
    expect(sys.particles()).toHaveLength(0);
    // 0x21 0x00: a 13-bit wait of 256
    expect(oneParticle([0x21, 0x00, 0xff]).pp.cmdWait).toBe(256);
  });

  it("textures: 0x40 sets the pose (and waits its count), turning DispTexture on when the group has it", () => {
    const { pp } = oneParticle([0x45, 0x01, 0xff]);
    expect(pp.poseNum).toBe(1);
    expect(pp.kind & KIND.DispTexture).toBeTruthy();
    expect(pp.cmdWait).toBe(5);
    // a pose the group doesn't have: no texture
    expect(oneParticle([0x40, 0x07, 0x01]).pp.kind & KIND.DispTexture).toBe(0);
    // 0xA1 turns it off again
    expect(oneParticle([0x40, 0x01, 0xa1, 0x01]).pp.kind & KIND.DispTexture).toBe(0);
  });

  it("colour tweens: 0xC0-0xCF / 0xD0-0xDF set the chosen channels over a count, drawn in 16.16 steps", () => {
    // prim to (0, 0, 0, 0) over 4 frames; env's red to 200 at once
    const { sys } = oneParticle([0xcf, 0x04, 0, 0, 0, 0, 0xd1, 0x00, 200, 0x7f]);
    const reds = [sys.particles()[0].primCol[0]];
    for (let i = 0; i < 4; i++) {
      sys.step();
      reds.push(sys.particles()[0].primCol[0]);
    }
    expect(reds).toEqual([255, 191, 127, 63, 0]);
    expect(sys.particles()[0].envCol).toEqual([200, 0, 0, 0]);
    expect(sys.particles()[0].primCol).toEqual([0, 0, 0, 0]);
  });

  it("size tweens: 0xA0 count, target (count 0 sets it at once)", () => {
    const { sys, pp } = oneParticle([0xa0, 0x02, ...f32(4), 0x7f]);
    expect(pp.size).toBe(1);
    sys.step();
    expect(pp.size).toBe(2.5);
    sys.step();
    expect(pp.size).toBe(4);
    expect(oneParticle([0xa0, 0x00, ...f32(7), 0x7f]).pp.size).toBe(7);
    // a 15-bit count (top bit set): 0x81 0x00 = 256
    expect(oneParticle([0xa0, 0x81, 0x00, ...f32(7), 0x7f]).pp.sizeCount).toBe(256);
  });

  it("velocity: 0x90 sets it, 0x98 adds, 0xA2 gravity and 0xA3 friction act each frame after the program", () => {
    // vel.y = 2, gravity 0.5, then wait
    const { sys, pp } = oneParticle([0x92, ...f32(2), 0xa2, ...f32(0.5), 0x7f]);
    expect(pp.kind & KIND.Gravity).toBeTruthy();
    expect(pp.vel.y).toBe(1.5); // the creation frame's physics: 2 - 0.5, then moved
    expect(pp.pos.y).toBe(1.5);
    sys.step();
    expect(pp.vel.y).toBe(1);
    expect(pp.pos.y).toBe(2.5);
    // add x twice, friction 0.5
    const b = oneParticle([0x99, ...f32(4), 0x99, ...f32(4), 0xa3, ...f32(0.5), 0x7f]).pp;
    expect(b.vel.x).toBe(4);
    expect(b.pos.x).toBe(4);
    // 0xAB scales it
    expect(oneParticle([0x91, ...f32(3), 0xab, ...f32(2), 0x7f]).pp.vel.x).toBe(6);
  });

  it("loops: 0xFA n ... 0xFB runs the body n times; 0xFC/0xFD mark and jump", () => {
    const { sys, pp } = oneParticle([0xfa, 0x03, 0x89, ...f32(1), 0x01, 0xfb, 0xff]);
    const xs = [pp.pos.x];
    for (let i = 0; i < 3; i++) {
      sys.step();
      xs.push(sys.particles()[0]?.localPos.x ?? -1);
    }
    expect(xs).toEqual([1, 2, 3, -1]); // the third pass falls through to the end
    // mark, add 1, wait, jump: forever
    const m = oneParticle([0xfc, 0x89, ...f32(1), 0x01, 0xfd]);
    for (let i = 0; i < 10; i++) m.sys.step();
    expect(m.pp.pos.x).toBe(11);
  });

  it("child spawns: 0xA4 puts a particle right after its parent, at its position; 0xEF a generator, with sort bits", () => {
    const parent = prog([0x81, ...f32(3), 0xa4, 0x00, 0x01, 0xef, 0x00, 0x02, 0x05, 0x7f]);
    const child = prog([0xcf, 0x00, 1, 2, 3, 4, 0x7f]);
    const gen = prog([0xff], { random: 0, kind: 0x400 });
    const sys = createSystem({ banks: [bankOf(parent, child, gen)] });
    const pp = sys.psGenerateParticle0(null, 0, 0, 0, 0, parent.bytes, 100, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, null, 1);
    const kid = pp.next!;
    expect(kid).toBeTruthy();
    expect(kid.pos.x).toBe(3);
    expect(kid.primCol).toEqual([1, 2, 3, 4]); // its program ran at once
    expect(kid.idnum).toBe(pp.idnum);
    const gens = sys.generators();
    expect(gens).toHaveLength(1);
    expect(gens[0].pos.x).toBe(3);
    expect((gens[0].kind >>> 25) & 7).toBe(5);
    expect(gens[0].type & 0x100).toBeTruthy();
    expect(gens[0].idnum).toBe(pp.idnum);
  });

  it("generators: `random` < 0 emits -random a frame, carrying the fraction; with particles left it waits to die", () => {
    // kind 0x100 starts the count at 0 here (1 + random is not > 0); life 1 particles last one frame after creation
    const g = prog([0x7f], { random: -2.5, kind: 0x100, genLife: 3, life: 1, radius: -2 });
    const sys = createSystem({ banks: [bankOf(g)] });
    const gen = sys.spawnGenerator(0, 0, { pos: [10, 0, 0] });
    expect(gen.count).toBe(0);
    const made: number[] = [];
    for (let i = 0; i < 3; i++) {
      sys.step();
      made.push(sys.particles().length);
    }
    expect(made).toEqual([2, 3, 2]); // 2.5 → 2 (0.5 left), 3.0 → 3, 2.5 → 2
    // radius -2: every particle on the circle of radius 2 round the generator, in its plane
    for (const p of sys.particles()) {
      expect(Math.hypot(p.pos.x - 10, p.pos.y)).toBeCloseTo(2, 5);
      expect(p.pos.z).toBe(0);
    }
    // genLife ran out with particles alive: it stays a frame, emitting none, then goes
    expect(sys.generators()).toHaveLength(1);
    sys.step();
    expect(sys.particles()).toHaveLength(0);
    expect(sys.generators()).toHaveLength(0);
  });

  it("the display sort puts TexEdge particles first and writes the order back", () => {
    const sys = createSystem({ banks: [bankOf(prog([0x7f]))] });
    const a = sys.psGenerateParticle0(null, 0, 0, 0, 0, new Uint8Array([0x7f]), 100, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, null, 1);
    const b = sys.psGenerateParticle0(null, 0, 0, KIND.TexEdge, 0, new Uint8Array([0x7f]), 100, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, null, 1);
    // newest first in the list: b (edge), a
    const c = sys.psGenerateParticle0(null, 0, 0, 0, 0, new Uint8Array([0x7f]), 100, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, null, 1);
    expect(sys.rawParticles()).toEqual([c, b, a]);
    sys.particleSort(0);
    expect(sys.rawParticles()).toEqual([b, c, a]);
  });

  it("draws a billboard 2 × size across, rotated by `rotate`, mirrored texture coordinates doubled", () => {
    const { sys } = oneParticle([0xb6, 0x00, ...f32(Math.PI / 2), 0xb1, 0x7f], { size: 2 });
    const q = billboardQuad(sys.particles()[0]);
    const xs = q.corners.map((c: number[]) => c[0]);
    const ys = q.corners.map((c: number[]) => c[1]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(4, 5);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(4, 5);
    expect(q.uv).toEqual([
      [0, 3],
      [0, 1],
      [2, 1],
      [2, 3],
    ]);
  });
});
