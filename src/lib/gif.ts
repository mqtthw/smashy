// A small GIF maker (round 1689), so a move on /frame-data can be saved as a moving picture without any server or
// library: every frame's colors are counted, boiled down to 255 (median cut), and packed the way GIF89a wants (LZW).
// Loaded only when someone presses Save.

type Frame = { data: Uint8ClampedArray | Uint8Array }; // RGBA, every pixel solid

const key = (r: number, g: number, b: number) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

/** Up to `most` colors standing for all of `counts` (15-bit color -> pixels), and which one each color becomes. */
function palette(counts: Uint32Array, most: number): { colors: number[][]; to: Uint8Array } {
  const used: number[] = [];
  for (let i = 0; i < counts.length; i++) if (counts[i]) used.push(i);
  const part = (c: number, axis: number) => (c >> (10 - axis * 5)) & 31;
  const spread = (box: number[]) => {
    let best = { axis: 0, size: -1 };
    for (let axis = 0; axis < 3; axis++) {
      let [lo, hi] = [31, 0];
      for (const c of box) {
        const v = part(c, axis);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      if (hi - lo > best.size) best = { axis, size: hi - lo };
    }
    return best;
  };
  const boxes = [{ list: used, ...spread(used) }];
  while (boxes.length < most) {
    let at = -1;
    let score = 0;
    boxes.forEach((b, i) => {
      if (b.list.length < 2) return;
      const s = b.size * Math.sqrt(b.list.reduce((n, c) => n + counts[c], 0));
      if (s > score) [at, score] = [i, s];
    });
    if (at < 0) break;
    const { list, axis } = boxes[at];
    list.sort((a, b) => part(a, axis) - part(b, axis));
    const half = list.reduce((n, c) => n + counts[c], 0) / 2;
    let cut = 0;
    for (let sum = 0; cut < list.length - 1 && sum < half; cut++) sum += counts[list[cut]];
    cut = Math.max(1, cut);
    const [a, b] = [list.slice(0, cut), list.slice(cut)];
    boxes.splice(at, 1, { list: a, ...spread(a) }, { list: b, ...spread(b) });
  }
  const to = new Uint8Array(counts.length);
  const colors = boxes.map(({ list }, i) => {
    const sum = [0, 0, 0, 0];
    for (const c of list) {
      to[c] = i;
      for (let axis = 0; axis < 3; axis++) sum[axis] += part(c, axis) * counts[c];
      sum[3] += counts[c];
    }
    return [0, 1, 2].map((axis) => Math.round(((sum[axis] / (sum[3] || 1)) * 255) / 31));
  });
  return { colors, to };
}

/** GIF's packing: runs of colors already seen become one code. */
function pack(pixels: Uint8Array, bits: number, out: number[]) {
  const clear = 1 << bits;
  let size = bits + 1;
  let next = clear + 2;
  let table = new Map<number, number>();
  let block: number[] = [];
  let hold = 0;
  let held = 0;
  const put = (code: number) => {
    hold |= code << held;
    held += size;
    while (held >= 8) {
      block.push(hold & 255);
      hold >>>= 8;
      held -= 8;
      if (block.length === 255) {
        out.push(255, ...block);
        block = [];
      }
    }
  };
  out.push(bits);
  put(clear);
  let run = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const c = pixels[i];
    const k = (run << 8) | c;
    const seen = table.get(k);
    if (seen !== undefined) {
      run = seen;
      continue;
    }
    put(run);
    if (next < 4096) {
      table.set(k, next);
      if (next === 1 << size) size++;
      next++;
    } else {
      put(clear);
      table = new Map();
      size = bits + 1;
      next = clear + 2;
    }
    run = c;
  }
  put(run);
  put(clear + 1);
  if (held > 0) block.push(hold & 255);
  if (block.length) out.push(block.length, ...block);
  out.push(0);
}

/** A looping GIF of the frames, each shown `delay` hundredths of a second. */
export function makeGif(frames: Frame[], width: number, height: number, delay: number): Uint8Array<ArrayBuffer> {
  const counts = new Uint32Array(32768);
  for (const { data } of frames) for (let i = 0; i < data.length; i += 4) counts[key(data[i], data[i + 1], data[i + 2])]++;
  const { colors, to } = palette(counts, 256);
  const two = (n: number) => [n & 255, n >> 8];
  const out: number[] = [...[..."GIF89a"].map((c) => c.charCodeAt(0)), ...two(width), ...two(height), 0xf7, 0, 0];
  for (let i = 0; i < 256; i++) out.push(...(colors[i] ?? [0, 0, 0]));
  out.push(0x21, 0xff, 11, ...[..."NETSCAPE2.0"].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  const parts: Uint8Array[] = [Uint8Array.from(out)];
  for (const { data } of frames) {
    const px = new Uint8Array(width * height);
    for (let i = 0; i < px.length; i++) px[i] = to[key(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])];
    const f: number[] = [0x21, 0xf9, 4, 0, ...two(delay), 0, 0, 0x2c, 0, 0, 0, 0, ...two(width), ...two(height), 0];
    pack(px, 8, f);
    parts.push(Uint8Array.from(f));
  }
  parts.push(Uint8Array.of(0x3b));
  const whole = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    whole.set(p, at);
    at += p.length;
  }
  return whole;
}
