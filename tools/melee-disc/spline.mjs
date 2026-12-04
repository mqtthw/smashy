// HSD splines and path animation (round 1119), from the decomp's sysdolphin/baselib/spline.c and jobj.c: a joint with
// a PATH track (HSD_A_J_PATH, type 4) is placed on the spline of the joint its AObj names, at the track's value (0 to
// 1) of the curve's length (splArcLengthPoint). Yoshi's Story's Randall rides one, round the stage every 1,200 frames.
import { valueAt } from "./figatree.mjs";
import { srt } from "./model.mjs";

const f = Math.fround;

/** HSD_Spline from a DAT (spline.h): type, control points, tension, total length, segment lengths, arc polynomials. */
export function readSpline(d, at) {
  const type = d.data[at];
  const numcv = d.data.readInt16BE(at + 2);
  const tension = d.f32(at + 4);
  const cvAt = d.u32(at + 8);
  const ncv = numcv + (type !== 0 ? 2 : 0);
  const cv = Array.from({ length: Math.max(0, type === 1 ? numcv * 3 : ncv) }, (_, i) => [d.f32(cvAt + i * 12), d.f32(cvAt + i * 12 + 4), d.f32(cvAt + i * 12 + 8)]);
  const totalLength = d.f32(at + 0xc);
  const segAt = d.u32(at + 0x10);
  const segLength = segAt ? Array.from({ length: numcv }, (_, i) => d.f32(segAt + i * 4)) : [];
  const polyAt = d.u32(at + 0x14);
  const segPoly = polyAt ? Array.from({ length: Math.max(0, numcv - 1) }, (_, i) => Array.from({ length: 5 }, (_, k) => d.f32(polyAt + (i * 5 + k) * 4))) : [];
  return { type, numcv, tension, cv, totalLength, segLength, segPoly };
}

const cardinal = (cp, tension, u) => {
  const u2 = u * u;
  const u3 = u2 * u;
  const c = [tension * (-u3 + 2 * u2 - u), (2 - tension) * u3 + (tension - 3) * u2 + 1, (tension - 2) * u3 + (3 - 2 * tension) * u2 + tension * u, tension * (u3 - u2)];
  return [0, 1, 2].map((k) => cp[0][k] * c[0] + cp[1][k] * c[1] + cp[2][k] * c[2] + cp[3][k] * c[3]);
};
const bspline = (cp, u) => {
  const u2 = u * u;
  const u3 = u2 * u;
  const u1 = 1 - u;
  const b = [(1 / 6) * u1 * u1 * u1, (1 / 6) * (4 + (3 * u3 - 6 * u2)), (1 / 6) * (3 * (-u3 + u2 + u) + 1), (1 / 6) * u3];
  return [0, 1, 2].map((k) => cp[0][k] * b[0] + cp[1][k] * b[1] + cp[2][k] * b[2] + cp[3][k] * b[3]);
};
const bezier = (cp, u) => {
  const u1 = 1 - u;
  const b = [u1 * u1 * u1, 3 * u * u1 * u1, 3 * u * u * u1, u * u * u];
  return [0, 1, 2].map((k) => cp[0][k] * b[0] + cp[1][k] * b[1] + cp[2][k] * b[2] + cp[3][k] * b[3]);
};

/** splGetSplinePoint: the point at parameter u (0 to 1) of the control points. */
export function splinePoint(s, u) {
  if (u < 0 || u > 1) return null;
  if (u < 1) {
    let t = u * (s.numcv - 1);
    const idx = Math.trunc(t);
    t -= idx;
    if (s.type === 0) return [0, 1, 2].map((k) => t * (s.cv[idx + 1][k] - s.cv[idx][k]) + s.cv[idx][k]);
    if (s.type === 1) return bezier(s.cv.slice(idx * 3, idx * 3 + 4), t);
    if (s.type === 2) return bspline(s.cv.slice(idx, idx + 4), t);
    return cardinal(s.cv.slice(idx, idx + 4), s.tension, t);
  }
  const idx = s.numcv - 1;
  if (s.type === 0) return [...s.cv[idx]];
  if (s.type === 1) return [...s.cv[idx * 3]];
  if (s.type === 2) return bspline(s.cv.slice(idx - 1, idx + 3), 1);
  return [...s.cv[idx + 1]];
}

const arcPoly = (c, t) => {
  const t2 = t * t;
  let r = c[0] * t2 * t2 + c[1] * t2 * t + c[2] * t2 + c[3] * t + c[4];
  if (r < 0 && r > -0.001) r = 0;
  return Math.sqrt(r);
};

/** splArcLengthGetParameter: the curve parameter at a share (0 to 1) of its length, by Simpson's rule per segment. */
export function arcParameter(s, a) {
  if (a <= 0) return 0;
  if (a >= 1) return 1;
  let idx = 0;
  while (s.segLength[idx + 1] < a) idx++;
  let result = 0;
  if (s.type === 0) result = (a - s.segLength[idx]) / (s.segLength[idx + 1] - s.segLength[idx]);
  else {
    let start = 0;
    let end = 1;
    let left = f(s.totalLength * (a - s.segLength[idx]));
    const c = s.segPoly[idx];
    while (Math.abs(start - end) >= 0.00001) {
      result = (start + end) / 2;
      const dx = (result - start) / 8;
      let mid = 0;
      let t = start + dx;
      for (let i = 2; i <= 8; i++) {
        mid += (i & 1 ? 2 : 4) * arcPoly(c, t);
        t += dx;
      }
      const simpsons = (dx * (mid + arcPoly(c, start) + arcPoly(c, result))) / 3;
      if (left < 0.00001 + simpsons) end = result;
      else {
        start = result;
        left -= simpsons;
      }
    }
  }
  return (result + idx) / (s.numcv - 1);
}

/** splArcLengthPoint. */
export const arcPoint = (s, a) => splinePoint(s, arcParameter(s, a));

/**
 * Turns each PATH track (type 4) of an animation into position keys (5, 6, 7), sampled every `step` frames along the
 * spline its AObj names (jobj.c HSD_JObjAnim: the value clamped to 0-1, splArcLengthPoint, SetTranslate), so the
 * drawers that place joints by position follow the path. `animRoot`: the AnimJoint tree (child, next, AObjDesc, in
 * the joints' order); `tracks`: animJointTracks' result, changed in place.
 */
export function pathToPositions(d, animRoot, tracks, step = 2) {
  const aobjs = [];
  const walk = (p) => {
    for (; p; p = d.u32(p + 4)) {
      aobjs.push(d.u32(p + 8));
      if (d.u32(p)) walk(d.u32(p));
    }
  };
  walk(animRoot);
  tracks.forEach((t, j) => {
    if (!t?.[4]?.length || !aobjs[j]) return;
    const splineJoint = d.u32(aobjs[j] + 0xc); // AObjDesc obj: the joint (desc) holding the spline
    const splineAt = splineJoint ? d.u32(splineJoint + 0x10) : 0; // JointDesc u: its HSD_Spline
    if (!splineAt) return;
    const s = readSpline(d, splineAt);
    // The curve is in the spline joint's own space: its rest scale, rotation and position (JointDesc +0x14 rotation,
    // +0x20 scale, +0x2C position) take it to the parent's, where the path joint's position lives (Randall: joint 3,
    // turned 180 degrees at (75.3, -101.5), puts the curve's first point on joint 1's rest position).
    const r = [0, 1, 2].map((k) => d.f32(splineJoint + 0x14 + k * 4));
    const sc = [0, 1, 2].map((k) => d.f32(splineJoint + 0x20 + k * 4));
    const tr = [0, 1, 2].map((k) => d.f32(splineJoint + 0x2c + k * 4));
    const m = srt(sc, r, tr);
    const toParent = (p) => [0, 1, 2].map((i) => m[i * 4] * p[0] + m[i * 4 + 1] * p[1] + m[i * 4 + 2] * p[2] + m[i * 4 + 3]);
    const end = Math.max(1, d.f32(aobjs[j] + 4));
    const keys = [[], [], []];
    for (let fr = 0; fr <= end + 0.001; fr += step) {
      const v = Math.max(0, Math.min(1, valueAt(t[4], fr)));
      const q = arcPoint(s, v);
      if (!q) continue;
      const p = toParent(q);
      for (let k = 0; k < 3; k++) keys[k].push({ frame: fr, value: p[k], slopeIn: 0, slopeOut: 0, op: 2 });
    }
    t[5] = keys[0];
    t[6] = keys[1];
    t[7] = keys[2];
  });
  return tracks;
}
