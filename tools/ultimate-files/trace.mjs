// Traces one posed frame of an Ultimate fighter (frames.py's triangles) into an outline, the way the Melee trainers'
// are (tools/melee-disc: filled side-on at CELLS cells a unit, the edge traced and simplified, inner lines where one
// part is in front of another). Shared by the Ultimate trainers' builders (round 1385; first written for round 1381).
import fs from "node:fs";
import { area, innerLines, simplify, simplifyOpen, trace } from "../melee-disc/outline.mjs";
import { fillDepth } from "../melee-disc/raster.mjs";

const CELLS = 6; // grid cells a unit
export const STORE = 4; // stored points a unit

/** One frame's outline loops and inner lines (stored points), how far it reaches in front (game units) and its lowest
 *  point (the back too). */
export function shapes(tris) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < tris.length; i += 3) {
    minX = Math.min(minX, tris[i]);
    maxX = Math.max(maxX, tris[i]);
    minY = Math.min(minY, tris[i + 1]);
    maxY = Math.max(maxY, tris[i + 1]);
  }
  const gx0 = Math.floor(minX * CELLS) - 2;
  const gx1 = Math.ceil(maxX * CELLS) + 2;
  const gy1 = Math.ceil(maxY * CELLS) + 2;
  const gy0 = Math.floor(minY * CELLS) - 2;
  const w = gx1 - gx0;
  const h = gy1 - gy0;
  const list = [];
  for (let i = 0; i < tris.length; i += 9) {
    const p = (k) => [tris[i + k] * CELLS - gx0, gy1 - tris[i + k + 1] * CELLS, tris[i + k + 2]];
    list.push([p(0), p(3), p(6)]);
  }
  const depth = fillDepth(w, h, list);
  const grid = depth.map((d) => (d === Infinity ? 0 : 1));
  const stored = (run) => run.flatMap(([x, y]) => [Math.round(((x + gx0) / CELLS) * STORE), Math.round(((y - gy1) / CELLS) * STORE)]);
  const loops = trace(grid, w, h).map((l) => simplify(l, 1.1)).filter((l) => l.length >= 3 && Math.abs(area(l)) >= 6).map(stored);
  const lines = innerLines(depth, w, h, 0.6, 10).map((r) => stored(simplifyOpen(r, 0.8))).filter((r) => r.length >= 4);
  return { loops, lines, front: maxX, back: minX, bottom: minY };
}

/** A run of points as its first point and then the steps between them (smaller files). */
export const deltas = (flat) => flat.map((v, i) => (i < 2 ? v : v - flat[i - 2]));

/** A fighter's posed states from frames.py's files, traced frame by frame. */
export function traceFighter(work, game) {
  const head = JSON.parse(fs.readFileSync(`${work}/${game}.json`, "utf8"));
  const bin = fs.readFileSync(`${work}/${game}.bin`);
  const all = new Float32Array(bin.buffer, bin.byteOffset, bin.length / 4);
  let at = 0;
  const states = {};
  const lines = {};
  const front = {};
  const bottom = {};
  const back = {};
  for (const [state, counts] of Object.entries(head.states)) {
    states[state] = [];
    lines[state] = [];
    front[state] = [];
    bottom[state] = [];
    back[state] = [];
    for (const n of counts) {
      const s = shapes(all.subarray(at, at + n * 9));
      at += n * 9;
      states[state].push(s.loops.map(deltas));
      lines[state].push(s.lines.map(deltas));
      front[state].push(s.front);
      bottom[state].push(s.bottom);
      back[state].push(s.back);
    }
  }
  return { states, lines, front, back, bottom };
}
