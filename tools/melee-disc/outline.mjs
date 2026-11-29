// Turns a filled grid into outlines (round 973): marching squares gives the edges between filled and empty cells,
// they are joined into closed loops (outer edges and holes alike), and each loop is simplified (Douglas-Peucker).
// Drawn with the even-odd rule, holes stay holes.

/** Closed loops of [x, y] grid-corner points around the filled cells. */
export function trace(g, w, h) {
  const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? g[y * w + x] : 0);
  // Each edge goes from one corner to the next with the filled cell on its left; keyed by its start corner.
  const next = new Map();
  const key = (x, y) => y * (w + 1) + x;
  const add = (x0, y0, x1, y1) => {
    const k = key(x0, y0);
    const list = next.get(k) ?? [];
    list.push([x1, y1]);
    next.set(k, list);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) add(x, y, x + 1, y);
      if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!at(x - 1, y)) add(x, y + 1, x, y);
    }
  }
  const loops = [];
  for (const [k0, list0] of next) {
    while (list0.length) {
      const loop = [];
      let k = k0;
      let [x, y] = [k0 % (w + 1), Math.floor(k0 / (w + 1))];
      for (let guard = 0; guard < 1e6; guard++) {
        loop.push([x, y]);
        const list = next.get(k);
        if (!list || !list.length) break;
        [x, y] = list.pop();
        k = key(x, y);
        if (k === k0) break;
      }
      if (loop.length > 2) loops.push(loop);
    }
  }
  return loops;
}

/** The loop with fewer points, none further than `tol` from where the loop was. */
export function simplify(loop, tol) {
  if (loop.length < 4) return loop;
  const keep = new Uint8Array(loop.length);
  // Split at the point furthest from the first, so the closed loop becomes two open runs.
  let far = 0;
  let farD = -1;
  for (let i = 1; i < loop.length; i++) {
    const d = (loop[i][0] - loop[0][0]) ** 2 + (loop[i][1] - loop[0][1]) ** 2;
    if (d > farD) {
      farD = d;
      far = i;
    }
  }
  const run = (a, b) => {
    const stack = [[a, b]];
    while (stack.length) {
      const [i, j] = stack.pop();
      const [ax, ay] = loop[i];
      const [bx, by] = loop[j % loop.length];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      let best = -1;
      let bestD = tol;
      for (let k = i + 1; k < j; k++) {
        const [px, py] = loop[k];
        const d = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
        if (d > bestD) {
          bestD = d;
          best = k;
        }
      }
      if (best >= 0) {
        keep[best] = 1;
        stack.push([i, best], [best, j]);
      }
    }
  };
  keep[0] = 1;
  keep[far] = 1;
  run(0, far);
  run(far, loop.length);
  return loop.filter((_, i) => keep[i]);
}

/** Area of a loop (positive or negative by direction). */
export const area = (loop) => loop.reduce((s, [x, y], i) => {
  const [x2, y2] = loop[(i + 1) % loop.length];
  return s + x * y2 - x2 * y;
}, 0) / 2;

/**
 * The inner lines (round 1032): where one part of the body is in front of another, seen from the side. `depth` is the
 * nearest depth in each cell (Infinity: empty); next to a cell more than `gap` nearer, a cell is on a line. The line
 * cells are walked into open runs of [x, y] cell-centre points; runs shorter than `minLen` cells are dropped.
 */
export function innerLines(depth, w, h, gap, minLen) {
  const on = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = depth[y * w + x];
      if (d === Infinity) continue;
      for (const [nx, ny] of [[x + 1, y], [x, y + 1], [x + 1, y + 1], [x - 1, y + 1]]) {
        if (nx < 0 || nx >= w || ny >= h) continue;
        const e = depth[ny * w + nx];
        if (e === Infinity || Math.abs(d - e) <= gap) continue;
        on[d > e ? y * w + x : ny * w + nx] = 1; // the cell behind: the line runs along the nearer part's edge
      }
    }
  }
  const N8 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  const around = (i) => {
    const x = i % w;
    const y = (i - x) / w;
    return N8.map(([dx, dy]) => [x + dx, y + dy]).filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < w && ny < h && on[ny * w + nx]).map(([nx, ny]) => ny * w + nx);
  };
  const seen = new Uint8Array(w * h);
  const runs = [];
  const walk = (start) => {
    const run = [start];
    seen[start] = 1;
    for (let cur = start; ; ) {
      const next = around(cur).find((n) => !seen[n]);
      if (next === undefined) break;
      seen[next] = 1;
      run.push(next);
      cur = next;
    }
    if (run.length >= minLen) runs.push(run.map((i) => [(i % w) + 0.5, Math.floor(i / w) + 0.5]));
  };
  // Ends first (one neighbour), so a line is walked from one end to the other; then whatever is left (loops, crossings).
  for (let i = 0; i < w * h; i++) if (on[i] && !seen[i] && around(i).length <= 1) walk(i);
  for (let i = 0; i < w * h; i++) if (on[i] && !seen[i]) walk(i);
  return runs;
}

/** An open run with fewer points, none further than `tol` from where it was (Douglas-Peucker). */
export function simplifyOpen(run, tol) {
  if (run.length < 3) return run;
  const keep = new Uint8Array(run.length);
  keep[0] = keep[run.length - 1] = 1;
  const stack = [[0, run.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const [ax, ay] = run[i];
    const [bx, by] = run[j];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let best = -1;
    let bestD = tol;
    for (let k = i + 1; k < j; k++) {
      const d = Math.abs((bx - ax) * (ay - run[k][1]) - (ax - run[k][0]) * (by - ay)) / len;
      if (d > bestD) {
        bestD = d;
        best = k;
      }
    }
    if (best >= 0) {
      keep[best] = 1;
      stack.push([i, best], [best, j]);
    }
  }
  return run.filter((_, i) => keep[i]);
}
