// Stages drawn live with WebGL (round 1060, behind a switch; docs/live-stages-plan.md): the stage's own meshes and
// materials from Matthew's disc (tools/melee-disc/build-live-stages.mjs), drawn each frame through the same camera
// as the still pictures and with the same colour rules (build-stages.mjs stageSurface), so what moves on the stage
// moves: Battlefield's sky slides and changes picture over its loop. Off, without WebGL, or until its files arrive,
// the still picture shows instead.
//
// On for everyone since round 1080 (Matthew, 2026-11-28: "Turn them on"). The switch: ?live-stage=0 on any page turns it
// off in this browser, ?live-stage=1 back on (kept in localStorage).
import { missed } from "./drawMisses";
import { gameFile } from "./gameFiles";

type Tev = { on: number; c: number[]; a: number[]; k: number[]; t0: number[]; t1: number[] };
type Tex = { tev?: Tev; img: number; coord: number; set: number; op: number; alphaOp: number; blend: number; scale: [number, number]; translate: [number, number]; repeat: [number, number]; wrap: [number, number] };
type Anim = { frames: number; diffuse?: [number, number, number][]; alpha?: number[]; tex?: ({ u?: number[]; v?: number[]; su?: number[]; sv?: number[]; blend?: number[]; img?: number[]; k?: number[][]; t0?: number[][]; t1?: number[][] } | null)[] };
type Mat = { diffuse: [number, number, number]; alpha: number; xlu: boolean; add: boolean; srcOne: boolean; textures: Tex[]; anim?: Anim; zTest?: boolean; zWrite?: boolean };
type Joint = { p: number; r: number[]; t: number[]; s: number[]; k?: Record<string, number[][]>; b?: number; z?: number };
type Meta = {
  v: number; box: [number, number, number, number]; eye: number; cam?: { pan: number; pitchK: number; yawK: number }; scale?: number; start?: number; hold?: boolean; loop: number; images: { url: string; w: number; h: number }[]; materials: Mat[];
  draws: [number, number, number, number][];
  /** Moving parts' joints and keyframes (round 1065), and the bones they move ([part, joint]; bone 0 doesn't move). */
  parts?: Record<string, { loop: number; joints: Joint[] }>;
  bones?: [number, number][];
  /** The big screen's pictures (round 1125): joints of `part`, one shown at a time; `forms`: by form kind. */
  screen?: { part: number; base: number; joints: number[]; forms: Record<string, number> };
};

/** A keyframed value at frame `f` (tools/melee-disc/figatree.mjs at): [frame, value, slope in, slope out, how]. */
function keyAt(ks: number[][], f: number): number {
  if (f <= ks[0][0]) return ks[0][1];
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i];
    const b = ks[i + 1];
    if (f > b[0]) continue;
    const len = b[0] - a[0];
    if (len <= 0) return b[1];
    const t = (f - a[0]) / len;
    if (b[4] === 1) return f === b[0] ? b[1] : a[1];
    if (b[4] === 2) return a[1] + (b[1] - a[1]) * t;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * len * a[3] + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * len * b[2];
  }
  return ks[ks.length - 1][1];
}

/** Scale, rotate about X, Y, Z, then move, as the game builds a joint's matrix (model.mjs srt): 3 x 4, by rows. */
function srt([sx, sy, sz]: number[], [rx, ry, rz]: number[], [tx, ty, tz]: number[]): number[] {
  const [cx, snx, cy, sny, cz, snz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  const r = [cy * cz, cz * sny * snx - snz * cx, cz * sny * cx + snz * snx, cy * snz, snz * sny * snx + cz * cx, snz * sny * cx - cz * snx, -sny, cy * snx, cy * cx];
  return [r[0] * sx, r[1] * sy, r[2] * sz, tx, r[3] * sx, r[4] * sy, r[5] * sz, ty, r[6] * sx, r[7] * sy, r[8] * sz, tz];
}
function mul(a: number[], b: number[]): number[] {
  const r = new Array<number>(12);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0);
  return r;
}

/** Each moving bone's matrix on frame `frame`, as WebGL wants them (4 x 4, by columns); bone 0 stays put. */
export function boneMatrices(meta: Pick<Meta, "parts" | "bones">, frame: number, hide?: Set<string>): Float32Array {
  const out = new Float32Array(48 * 16);
  const id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const put = (i: number, m: number[]) => out.set([m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, m[3], m[7], m[11], 1], i * 16);
  put(0, id);
  const worlds = new Map<number, number[][]>();
  (meta.bones ?? []).forEach(([part, joint], i) => {
    let world = worlds.get(part);
    if (!world) {
      const p = meta.parts?.[part];
      if (!p) return;
      const f = p.loop > 1 ? ((frame % p.loop) + p.loop) % p.loop : 0;
      world = [];
      for (const j of p.joints) {
        const v = (ty: number, def: number) => (j.k?.[ty] ? keyAt(j.k[ty], f) : def);
        const local = srt([v(8, j.s[0]), v(9, j.s[1]), v(10, j.s[2])], [v(1, j.r[0]), v(2, j.r[1]), v(3, j.r[2]) + (j.z ? j.z * frame : 0)], [v(5, j.t[0]), v(6, j.t[1]), v(7, j.t[2])]);
        const w = j.p < 0 ? local : mul(world[j.p], local);
        // A billboard (jobj.h; round 1074: FD's star glow, Dream Land's and Fountain's sparkles) faces the camera, which
        // looks straight down Z: keep where it is and its size, drop its turn (all but its own roll for the kind that
        // keeps it, 0x800).
        if (j.b) {
          const len = (c: number) => Math.hypot(w[c], w[4 + c], w[8 + c]);
          const [sx, sy, sz] = [len(0), len(1), len(2)];
          const roll = (j.b & 0xe00) === 0x800 ? v(3, j.r[2]) : 0;
          const [c, sn] = [Math.cos(roll), Math.sin(roll)];
          world.push([c * sx, -sn * sy, 0, w[3], sn * sx, c * sy, 0, w[7], 0, 0, sz, w[11]]);
        } else world.push(w);
      }
      worlds.set(part, world);
    }
    // A hidden joint (round 1125: the big screen's pictures not showing) is shrunk to nothing.
    if (i + 1 < 48) put(i + 1, hide?.has(`${part}:${joint}`) ? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] : (world[joint] ?? id));
  });
  return out;
}

/** Stages that have live files. */
export const LIVE_STAGES = new Set(["battlefield", "fd", "yoshis", "fountain", "dreamland", "stadium", "stadiumNormal", "stadiumFire", "stadiumGrass", "stadiumWater", "stadiumRock"]);
const KEY = "smashy.liveStages";

/** Whether live stages are on: yes unless this browser turned them off (?live-stage=0). */
export function liveStagesOn(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const q = new URLSearchParams(window.location.search).get("live-stage");
    if (q === "1") window.localStorage.setItem(KEY, "1");
    else if (q === "0") window.localStorage.setItem(KEY, "0");
    return window.localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}

type Loaded = { meta: Meta; verts: ArrayBuffer; images: HTMLImageElement[] };
const loaded = new Map<string, Loaded | "loading" | "failed">();
const listeners = new Set<() => void>();
/** Call `f` when a live stage's files arrive (to draw again). */
export function onLiveStage(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

async function load(key: string) {
  loaded.set(key, "loading");
  try {
    const base = `stages/live/${key}`;
    const [meta, gz] = await Promise.all([fetch(gameFile(`${base}.json`)).then((r) => (r.ok ? (r.json() as Promise<Meta>) : Promise.reject(new Error("meta")))), fetch(gameFile(`${base}.bin`)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("bin"))))]);
    const verts = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const images = await Promise.all(
      meta.images.map(
        (im) =>
          new Promise<HTMLImageElement>((ok, no) => {
            const i = new Image();
            i.onload = () => ok(i);
            i.onerror = () => no(new Error(im.url));
            i.src = im.url;
          }),
      ),
    );
    loaded.set(key, { meta, verts, images });
    listeners.forEach((f) => f());
  } catch {
    loaded.set(key, "failed");
  }
}

const VS = `#version 300 es
in vec3 pos; in vec4 uv; in vec3 nrm; in vec4 col; in float bone;
uniform mat4 bones[48];
uniform vec2 centre; uniform float eye; uniform vec4 map; uniform vec2 size; uniform vec2 lean; uniform float stageScale; uniform vec2 root;
out vec4 vUv; out vec3 vN; out vec4 vCol;
void main() {
  // Depth: nearer (larger z) is smaller, squeezed into -1..1 however far back it is (FD's background is thousands of
  // units away).
  int b = int(bone + 0.5);
  // The stage's own scale joint, parent of everything (round 1119; gr/ground.c get_jobj_inline): Battlefield 0.8,
  // Fountain 0.75, Yoshi's Story 0.7. Without it the models were bigger than the collision lines the fighters stand on.
  vec3 w = (b > 0 ? (bones[b] * vec4(pos, 1.0)).xyz : pos);
  // The part's own root (round 1121): Pokémon Stadium squashes a form flat and lifts or sinks it (grpstadium.c
  // grStadium_801D1840): y scaled by root.x, then moved by root.y.
  w.y = w.y * root.x + root.y;
  w *= stageScale;
  // The game camera's turn and downward look (round 1101): what's further back shifts by its depth times their
  // tangents, the fighters' plane (z = 0) staying where it is.
  w.xy -= w.z * lean;
  // As clip coordinates over q, the distance in front of the eye (round 1101): the screen place is p = centre +
  // (w.xy - centre) * eye / q, and the GPU divides by q itself, so what's behind the eye (q < 0: Fountain's misty floor
  // reaching past a close camera) is cut off instead of blown up.
  float q = eye - w.z;
  vec2 pq = centre * q + (w.xy - centre) * eye;
  vec2 pxq = vec2(map.x * pq.x + map.y * q, map.z * pq.y + map.w * q);
  gl_Position = vec4(pxq.x / size.x * 2.0 - q, q - pxq.y / size.y * 2.0, -w.z / (abs(w.z) + 1000.0) * q, q);
  vUv = uv; vN = b > 0 ? mat3(bones[b]) * nrm : nrm; vCol = col;
}`;

// stageSurface (build-stages.mjs) in a shader: up to four textures, colour ops 1-8 and alpha ops 1-7 as it has them.
const FS = `#version 300 es
precision highp float;
in vec4 vUv; in vec3 vN; in vec4 vCol;
uniform vec3 diffuse; uniform float alpha; uniform int ntex; uniform bool solid; uniform int addMode;
uniform sampler2D t0; uniform sampler2D t1; uniform sampler2D t2; uniform sampler2D t3;
uniform ivec4 coord; uniform ivec4 set; uniform ivec4 op; uniform ivec4 aop; uniform vec4 blend;
uniform vec4 scaleA; uniform vec4 scaleB; uniform vec4 moveA; uniform vec4 moveB;
// Each texture's own colour stage (round 1099; tobj.c MakeColorGenTExp): on (1 colour, 2 alpha), its four colour and
// alpha inputs (numbered as build-live-stages.mjs TEV_C / TEV_A), and its konst, tev0 and tev1 colours (0-1).
uniform ivec4 tevOn; uniform ivec4 tevC[4]; uniform ivec4 tevA[4]; uniform vec4 tevK[4]; uniform vec4 tevR0[4]; uniform vec4 tevR1[4];
out vec4 outCol;
vec3 tcIn(int code, vec4 s, vec4 k, vec4 r0, vec4 r1) {
  if (code == 1) return vec3(1.0);
  if (code == 2) return vec3(0.5);
  if (code == 3) return s.rgb;
  if (code == 4) return vec3(s.a);
  if (code == 5) return k.rgb;
  if (code == 6) return vec3(k.r);
  if (code == 7) return vec3(k.g);
  if (code == 8) return vec3(k.b);
  if (code == 9) return vec3(k.a);
  if (code == 10) return r0.rgb;
  if (code == 11) return vec3(r0.a);
  if (code == 12) return r1.rgb;
  if (code == 13) return vec3(r1.a);
  return vec3(0.0);
}
float taIn(int code, vec4 s, vec4 k, vec4 r0, vec4 r1) {
  if (code == 4) return s.a;
  if (code == 6) return k.r;
  if (code == 7) return k.g;
  if (code == 8) return k.b;
  if (code == 9) return k.a;
  if (code == 11) return r0.a;
  if (code == 13) return r1.a;
  return 0.0;
}
vec4 pick(int i, vec2 st) {
  if (i == 0) return texture(t0, st);
  if (i == 1) return texture(t1, st);
  if (i == 2) return texture(t2, st);
  return texture(t3, st);
}
void main() {
  vec3 c = diffuse;
  float a = alpha;
  vec3 n = normalize(vN);
  for (int i = 0; i < 4; i++) {
    if (i >= ntex) break;
    vec2 st = coord[i] == 1 ? vec2(0.5 + n.x * 0.5, 0.5 - n.y * 0.5) : (set[i] == 0 ? vUv.xy : vUv.zw);
    vec2 sc = i < 2 ? (i == 0 ? scaleA.xy : scaleA.zw) : (i == 2 ? scaleB.xy : scaleB.zw);
    vec2 mv = i < 2 ? (i == 0 ? moveA.xy : moveA.zw) : (i == 2 ? moveB.xy : moveB.zw);
    vec4 s = pick(i, st * sc + mv);
    int on = tevOn[i];
    if (on > 0) {
      vec4 k = tevK[i]; vec4 r0 = tevR0[i]; vec4 r1 = tevR1[i]; ivec4 ci = tevC[i]; ivec4 ai = tevA[i];
      vec4 t = s;
      if (on == 1 || on == 3) t.rgb = clamp(tcIn(ci.w, s, k, r0, r1) + mix(tcIn(ci.x, s, k, r0, r1), tcIn(ci.y, s, k, r0, r1), tcIn(ci.z, s, k, r0, r1)), 0.0, 1.0);
      if (on >= 2) t.a = clamp(taIn(ai.w, s, k, r0, r1) + mix(taIn(ai.x, s, k, r0, r1), taIn(ai.y, s, k, r0, r1), taIn(ai.z, s, k, r0, r1)), 0.0, 1.0);
      s = t;
    }
    int o = op[i];
    if (o == 5) c = s.rgb;
    else if (o == 4) c = c * s.rgb;
    else if (o == 3) c = mix(c, s.rgb, blend[i]);
    else if (o == 1) c = mix(c, s.rgb, s.a);
    else if (o == 2) c = c + (s.rgb - c) * s.rgb;
    else if (o == 7) c = min(vec3(1.0), c + s.rgb);
    else if (o == 8) c = max(vec3(0.0), c - s.rgb);
    int q = aop[i];
    if (q == 4) a = s.a;
    else if (q == 3 || q == 1) a = a * s.a;
    else if (q == 2) a = a + (s.a - a) * blend[i];
    else if (q == 6) a = min(1.0, a + s.a);
    else if (q == 7) a = max(0.0, a - s.a);
  }
  c *= vCol.rgb;
  a = clamp(a * vCol.a, 0.0, 1.0);
  if (solid) { if (a < 0.5) discard; a = 1.0; }
  // A glow added on top (round 1074): its light, already weighed (by its alpha, or not: addMode 2), and how much it
  // covers by how bright it is, as the pictures add it; so it can't make a see-through sky behind it look darker.
  if (addMode > 0) { vec3 k = c * (addMode == 2 ? 1.0 : a); outCol = vec4(k, a * max(c.r, max(c.g, c.b))); return; }
  outCol = vec4(c, a);
}`;

/** One stage file's mesh on the GPU (round 1121: several at once, for Pokémon Stadium's forms). */
type Mesh = { vao: WebGLVertexArrayObject; count: number; tex: Map<string, WebGLTexture>; uni: Map<number, MatU> };
type GLState = { gl: WebGL2RenderingContext; prog: WebGLProgram; u: Record<string, WebGLUniformLocation | null>; meshes: Map<string, Mesh> };
let canvas: HTMLCanvasElement | null = null;
let state: GLState | null = null;
let broken = false;

function setup(key: string, data: Loaded): (GLState & { mesh: Mesh }) | null {
  if (broken || typeof document === "undefined") return null;
  const have = state?.meshes.get(key);
  if (state && have) return { ...state, mesh: have };
  canvas ??= document.createElement("canvas");
  const gl = (state?.gl ?? canvas.getContext("webgl2", { premultipliedAlpha: false, antialias: true })) as WebGL2RenderingContext | null;
  if (!gl) {
    broken = true;
    return null;
  }
  const shader = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
    return sh;
  };
  try {
    const prog = state?.prog ?? gl.createProgram()!;
    if (!state) {
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
    }
    const dv = new DataView(data.verts);
    const nv = dv.getUint32(0, true);
    const ni = dv.getUint32(4, true);
    const VSIZE = 36;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(data.verts, 8, nv * VSIZE), gl.STATIC_DRAW);
    const attr = (name: string, n: number, type: number, norm: boolean, off: number) => {
      const loc = gl.getAttribLocation(prog, name);
      if (loc < 0) return;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, type, norm, VSIZE, off);
    };
    attr("pos", 3, gl.FLOAT, false, 0);
    attr("uv", 4, gl.FLOAT, false, 12);
    attr("nrm", 3, gl.BYTE, true, 28);
    attr("bone", 1, gl.UNSIGNED_BYTE, false, 31);
    attr("col", 4, gl.UNSIGNED_BYTE, true, 32);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(data.verts, 8 + nv * VSIZE, ni), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const names = ["addMode", "bones", "centre", "eye", "lean", "stageScale", "root", "map", "size", "diffuse", "alpha", "ntex", "solid", "t0", "t1", "t2", "t3", "coord", "set", "op", "aop", "blend", "scaleA", "scaleB", "moveA", "moveB", "tevOn", "tevC", "tevA", "tevK", "tevR0", "tevR1"];
    const u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)]));
    state ??= { gl, prog, u, meshes: new Map() };
    const mesh: Mesh = { vao, count: ni, tex: new Map(), uni: new Map() };
    state.meshes.set(key, mesh);
    return { ...state, mesh };
  } catch (e) {
    // Shown once, so a browser that can't draw it says why (the picture shows instead).
    console.warn("Live stage drawing is off:", e);
    broken = true;
    return null;
  }
}

/** A picture as a texture with the wrap modes asked for (0 clamp, 1 repeat, 2 mirror), made once. */
function texture(gl: WebGL2RenderingContext, mesh: Mesh, data: Loaded, img: number, wrap: [number, number]): WebGLTexture {
  const k = `${img}:${wrap[0]}:${wrap[1]}`;
  let t = mesh.tex.get(k);
  if (t) return t;
  t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, data.images[img]);
  const mode = (m: number) => (m === 1 ? gl.REPEAT : m === 2 ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mode(wrap[0]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, mode(wrap[1]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  mesh.tex.set(k, t);
  return t;
}

/**
 * The stage drawn live on `frame` (the stage's own frame count, from when it loaded) into `ctx`, placed by `sx` and
 * `sy` as the picture would be. False when it can't be (off, no WebGL, not loaded yet): draw the picture instead.
 */
/** Another stage file drawn in the same pass (round 1121): Pokémon Stadium's forms, squashed (`sy`) and lifted (`ty`). */
export type LiveExtra = { key: string; sy: number; ty: number; frame: number };

export function drawLiveStage(ctx: CanvasRenderingContext2D, key: string | null | undefined, sx: (x: number) => number, sy: (y: number) => number, frame: number, extras: LiveExtra[] = [], screen: number | null = null): boolean {
  if (!key || !LIVE_STAGES.has(key) || broken || !liveStagesOn()) return false;
  const got = loaded.get(key);
  if (!got) void load(key);
  if (!got || got === "loading") {
    missed(); // its files are on their way: the still picture for now
    return false;
  }
  if (got === "failed") return false;
  const st = setup(key, got);
  if (!st || !canvas) return false;
  const { gl, u } = st;
  // Game units to the canvas's own pixels: the 2D context's transform (its pixel ratio) on top of sx and sy. Drawn at
  // most 1.5 pixels to a screen point and scaled up (round 1074): a phone's 3x screen would be four times the work
  // for a background, and the Mac's iPhone Simulator played at 0.77x speed with it.
  const m = ctx.getTransform();
  const k = Math.min(1, 1.5 / Math.max(1, Math.abs(m.a)));
  const W = Math.max(1, Math.round(ctx.canvas.width * k));
  const H = Math.max(1, Math.round(ctx.canvas.height * k));
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ax = sx(1) - sx(0);
  const bx = sx(0);
  const ay = sy(1) - sy(0);
  const by = sy(0);
  const { meta } = got;
  const [x0, x1, y0, y1] = meta.box;
  gl.viewport(0, 0, W, H);
  gl.clearColor(0, 0, 0, 0);
  gl.clearDepth(1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(st.prog);
  // The game's camera where the view is (round 1101; cm/camera.c, constants cm_803BCCA0 and cm_803BCB64): looking at
  // the view's middle from as far as a 30-degree field of view needs for the height shown (at least the picture's
  // distance), pitched down by the stage's
  // pan plus (30 - the view's height) × its pitch factor (kept within -7..5 degrees), and turned by -(its x) × its
  // turn factor (within ±17.5 degrees; the screen's 1.217 aspect on top). Older stage files without `cam` keep the
  // picture's fixed camera.
  const cssW = ctx.canvas.width / Math.abs(m.a || 1);
  const cssH = ctx.canvas.height / Math.abs(m.d || 1);
  const midX = (cssW / 2 - bx) / ax;
  const midY = (cssH / 2 - by) / ay;
  const cam = meta.cam;
  const rad = Math.PI / 180;
  if (cam) {
    const pitch = cam.pan + Math.max(-7, Math.min(5, -(midY - 30) * cam.pitchK));
    const yaw = Math.max(-17.5, Math.min(17.5, -midX * cam.yawK));
    gl.uniform2f(u.centre, midX, midY);
    // Never closer than the picture's own distance: the player frames far tighter than Melee's camera ever does (its
    // box is the fighters' with room around them), and from the game's distance for a close-up FD's top became a wide
    // band in front of the fighters.
    gl.uniform1f(u.eye, Math.max(meta.eye, Math.abs(cssH / ay) / 2 / Math.tan(15 * rad)));
    gl.uniform2f(u.lean, 1.2173333 * Math.tan(yaw * rad), Math.tan(-pitch * rad));
  } else {
    gl.uniform2f(u.centre, (x0 + x1) / 2, (y0 + y1) / 2);
    gl.uniform1f(u.eye, meta.eye);
    gl.uniform2f(u.lean, 0, 0);
  }
  gl.uniform4f(u.map, ax * m.a * k, (bx * m.a + m.e) * k, ay * m.d * k, (by * m.d + m.f) * k);
  gl.uniform2f(u.size, W, H);
  ["t0", "t1", "t2", "t3"].forEach((n, i) => gl.uniform1i(u[n], i));
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LESS);
  // The big screen's picture (round 1125): the next form's while the game shows it, else the everyday one.
  const sc = meta.screen;
  const showing = sc ? ((screen !== null ? sc.forms[screen] : undefined) ?? sc.base) : null;
  const hide = sc ? new Set(sc.joints.filter((j) => j !== showing).map((j) => `${sc.part}:${j}`)) : undefined;
  drawMesh(gl, u, st.mesh, got, frame, 1, 0, hide);
  for (const e of extras) {
    if (!LIVE_STAGES.has(e.key) || e.sy <= 0) continue;
    const x = loaded.get(e.key);
    if (!x) void load(e.key);
    if (!x || x === "loading" || x === "failed") continue;
    const xs = setup(e.key, x);
    if (xs) drawMesh(gl, u, xs.mesh, x, e.frame, e.sy, e.ty);
  }
  gl.depthMask(true);
  gl.enable(gl.DEPTH_TEST);
  gl.bindVertexArray(null);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
  return true;
}

/** One stage file's triangles, its bones and materials at `frame`, its root squashed by `rsy` and lifted by `rty`. */
function drawMesh(gl: WebGL2RenderingContext, u: Record<string, WebGLUniformLocation | null>, mesh: Mesh, got: Loaded, frame: number, rsy: number, rty: number, hide?: Set<string>) {
  const { meta } = got;
  gl.bindVertexArray(mesh.vao);
  gl.uniform1f(u.stageScale, meta.scale ?? 1);
  gl.uniform2f(u.root, rsy, rty);
  // An animation that plays once and holds its last pose (round 1121: Pokémon Stadium's rock cart, 512 frames).
  const holdEnd = Math.max(1, ...Object.values(meta.parts ?? {}).map((p) => p.loop));
  const at = meta.hold ? Math.max(0, Math.min(frame, holdEnd - 0.01)) : frame - (meta.start ?? 0);
  gl.uniformMatrix4fv(u.bones, false, boneMatrices(meta, at, hide));
  const f = ((Math.floor(at) % meta.loop) + meta.loop) % meta.loop;
  // Round 1149 (Matthew: "it's so choppy"): FD is 1,349 draws a frame and Battlefield 1,052, each a material's ~25
  // settings sent to the graphics card, which took most of a frame. Each material's settings are now worked out once per
  // animation frame (matUniforms) and only the ones that differ from the last draw's are sent (glSetter).
  const set = glSetter(gl);
  for (const [mi, first, count, glass] of meta.draws) {
    const mat = meta.materials[mi];
    const a = mat.anim;
    const af = a ? f % a.frames : 0;
    const m = matUniforms(mesh, meta, mi, af);
    set.f(u.diffuse, m.diffuse);
    set.f(u.alpha, m.alpha);
    set.i(u.ntex, m.ntex);
    set.i(u.coord, m.coord);
    set.i(u.set, m.set);
    set.i(u.op, m.op);
    set.i(u.aop, m.aop);
    set.f(u.blend, m.blend);
    set.f(u.scaleA, m.scaleA);
    set.f(u.scaleB, m.scaleB);
    set.i(u.tevOn, m.tevOn);
    set.i(u.tevC, m.tevC);
    set.i(u.tevA, m.tevA);
    set.f(u.tevK, m.tevK);
    set.f(u.tevR0, m.tevR0);
    set.f(u.tevR1, m.tevR1);
    set.f(u.moveA, m.moveA);
    set.f(u.moveB, m.moveB);
    m.tex.forEach(([img, wrap], i) => set.tex(i, texture(gl, mesh, got, img, wrap)));
    set.i(u.solid, glass ? 0 : 1);
    set.i(u.addMode, glass && mat.add ? (mat.srcOne ? 2 : 1) : 0);
    // The material's own depth settings where it has them (round 1074: FD's star glow isn't hidden by the star's core).
    set.cap(gl.DEPTH_TEST, mat.zTest !== false);
    if (glass) {
      set.cap(gl.BLEND, true);
      set.depthMask(false);
      if (mat.add) set.blend(1); // the shader has weighed it (addMode)
      else set.blend(2);
    } else {
      set.cap(gl.BLEND, false);
      set.depthMask(mat.zWrite !== false);
    }
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, first * 4);
  }
}

/**
 * Sends WebGL settings only when they differ from what this pass last sent (round 1149). Made fresh for each mesh drawn,
 * so state set elsewhere between meshes is never assumed.
 */
function glSetter(gl: WebGL2RenderingContext) {
  const last = new Map<WebGLUniformLocation, Float32Array | Int32Array>();
  const caps = new Map<number, boolean>();
  const units: (WebGLTexture | null)[] = [];
  let mask: boolean | null = null;
  let mode = 0;
  const same = (loc: WebGLUniformLocation, v: Float32Array | Int32Array) => {
    const was = last.get(loc);
    if (was === v) return true;
    if (was && was.length === v.length) {
      let i = 0;
      while (i < v.length && was[i] === v[i]) i++;
      if (i === v.length) return true;
    }
    last.set(loc, v);
    return false;
  };
  return {
    f(loc: WebGLUniformLocation | null, v: Float32Array) {
      if (!loc || same(loc, v)) return;
      if (v.length === 1) gl.uniform1f(loc, v[0]);
      else if (v.length === 3) gl.uniform3fv(loc, v);
      else gl.uniform4fv(loc, v);
    },
    i(loc: WebGLUniformLocation | null, v: Int32Array | number) {
      if (!loc) return;
      const arr = typeof v === "number" ? (v === 0 ? ZERO : v === 1 ? ONE : v === 2 ? TWO : new Int32Array([v])) : v;
      if (same(loc, arr)) return;
      if (arr.length === 1) gl.uniform1i(loc, arr[0]);
      else gl.uniform4iv(loc, arr);
    },
    tex(unit: number, t: WebGLTexture) {
      if (units[unit] === t) return;
      units[unit] = t;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
    },
    cap(cap: number, on: boolean) {
      if (caps.get(cap) === on) return;
      caps.set(cap, on);
      if (on) gl.enable(cap);
      else gl.disable(cap);
    },
    depthMask(on: boolean) {
      if (mask === on) return;
      mask = on;
      gl.depthMask(on);
    },
    /** 1: added (ONE, ONE); 2: see-through (alpha over). */
    blend(m: 1 | 2) {
      if (mode === m) return;
      mode = m;
      if (m === 1) gl.blendFunc(gl.ONE, gl.ONE);
      else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    },
  };
}
const ZERO = new Int32Array([0]);
const ONE = new Int32Array([1]);
const TWO = new Int32Array([2]);

type MatU = {
  diffuse: Float32Array; alpha: Float32Array; ntex: Int32Array; coord: Int32Array; set: Int32Array; op: Int32Array; aop: Int32Array;
  blend: Float32Array; scaleA: Float32Array; scaleB: Float32Array; tevOn: Int32Array; tevC: Int32Array; tevA: Int32Array;
  tevK: Float32Array; tevR0: Float32Array; tevR1: Float32Array; moveA: Float32Array; moveB: Float32Array; tex: [number, [number, number]][];
};

/** Material `mi`'s settings on its animation frame `af`, worked out once and kept with the mesh (round 1149). */
function matUniforms(mesh: Mesh, meta: Meta, mi: number, af: number): MatU {
  const key = mi * 65536 + af;
  const had = mesh.uni.get(key);
  if (had) return had;
  const mat = meta.materials[mi];
  const a = mat.anim;
  const diffuse = a?.diffuse?.[af] ?? mat.diffuse;
  const tx = mat.textures.slice(0, 4);
  const pad = <T,>(v: T[], d: T) => [0, 1, 2, 3].map((i) => v[i] ?? d);
  // The game's texture matrix (sysdolphin tobj.c MakeTextureMtx): (uv - translate) × repeat / scale, a mirrored T
  // shifted one tile (round 1097; until then (uv × repeat × scale + translate), which smeared Dream Land's tree top and
  // hid Pokémon Stadium's field).
  // The scale may move too (round 1099: tobj.h HSD_A_T_SCAU/SCAV).
  const scaleOf = (i: number, k: 0 | 1) => (k === 0 ? a?.tex?.[i]?.su?.[af] : a?.tex?.[i]?.sv?.[af]) ?? tx[i].scale[k] ?? 1;
  const perI = (i: number, k: 0 | 1) => (Math.abs(scaleOf(i, k)) < 1e-6 ? 0 : (tx[i].repeat[k] || 1) / scaleOf(i, k));
  const sc = tx.map((_, i) => [perI(i, 0), perI(i, 1)]);
  const mv = tx.map((t, i) => {
    const u = a?.tex?.[i]?.u?.[af] ?? (t.translate[0] || 0);
    const v = a?.tex?.[i]?.v?.[af] ?? (t.translate[1] || 0);
    return [-u * perI(i, 0), -v * perI(i, 1) - (t.wrap[1] === 2 ? 1 : 0)];
  });
  const two = (v: number[][], k: number) => [...(v[k] ?? [1, 1]), ...(v[k + 1] ?? [1, 1])];
  // The colour stages (round 1099), with FD's moving konst colours.
  const tevs = [0, 1, 2, 3].map((i) => tx[i]?.tev);
  const reg = (i: number, name: "k" | "t0" | "t1") => (a?.tex?.[i]?.[name]?.[af] ?? tevs[i]?.[name] ?? [0, 0, 0, 0]).map((v) => v / 255);
  const m: MatU = {
    diffuse: new Float32Array([diffuse[0], diffuse[1], diffuse[2]]),
    alpha: new Float32Array([a?.alpha?.[af] ?? mat.alpha]),
    ntex: new Int32Array([tx.length]),
    coord: new Int32Array(pad(tx.map((t) => t.coord), 0)),
    set: new Int32Array(pad(tx.map((t) => (t.set ? 1 : 0)), 0)),
    op: new Int32Array(pad(tx.map((t) => t.op), 0)),
    aop: new Int32Array(pad(tx.map((t) => t.alphaOp), 0)),
    blend: new Float32Array(pad(tx.map((t, i) => a?.tex?.[i]?.blend?.[af] ?? (t.blend || 0)), 0)),
    scaleA: new Float32Array(two(sc, 0)),
    scaleB: new Float32Array(two(sc, 2)),
    tevOn: new Int32Array(tevs.map((t) => t?.on ?? 0)),
    tevC: new Int32Array(tevs.flatMap((t) => t?.c ?? [0, 0, 0, 0])),
    tevA: new Int32Array(tevs.flatMap((t) => t?.a ?? [0, 0, 0, 0])),
    tevK: new Float32Array([0, 1, 2, 3].flatMap((i) => reg(i, "k"))),
    tevR0: new Float32Array([0, 1, 2, 3].flatMap((i) => reg(i, "t0"))),
    tevR1: new Float32Array([0, 1, 2, 3].flatMap((i) => reg(i, "t1"))),
    moveA: new Float32Array([...(mv[0] ?? [0, 0]), ...(mv[1] ?? [0, 0])]),
    moveB: new Float32Array([...(mv[2] ?? [0, 0]), ...(mv[3] ?? [0, 0])]),
    tex: tx.map((t, i) => [a?.tex?.[i]?.img?.[af] ?? t.img, t.wrap]),
  };
  mesh.uni.set(key, m);
  return m;
}
