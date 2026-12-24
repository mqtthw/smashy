// Draws the Christmas pictures in public/season/ in Chrome: the Santa hat for the logo's S (red plush over a
// lit, folded shape, every hair drawn; Matthew turned down a flat, shiny one as "plastic"), and the settled snow. All original.
//   node tools/seasons/christmas.mjs
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";

const letter = readFileSync("src/components/Logo.tsx", "utf8").match(/id=\{`\$\{id\}-s`\} d="([^"]+)"/)[1];

/** The hat, in the logo's own units (292 x 200 of them, S pixels each). Runs in the page. */
const draw = (sd) => {
  const S = 4, X0 = -42, Y0 = -337, w = 292 * S, h = 200 * S; let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, bt = (a, b) => a + rnd() * (b - a);
  const mk = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d", { willReadFrequently: true }); return [c, g]; };
  const frame = (g) => { g.setTransform(S, 0, 0, S, -X0 * S, -Y0 * S); g.translate(82, -209); g.rotate(-11 * Math.PI / 180); };
  // value noise
  const P = Array.from({ length: 65536 }, () => rnd()); const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (m, n) => P[((m & 255) << 8) | (n & 255)]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; };
  function cloth(path, folds, puff, tone) { // an inflated piece of velvet with folds
    const K = 4, cw = w / K, ch = h / K; const [mc, mg] = mk(); frame(mg); mg.fill(new Path2D(path)); const small = document.createElement("canvas"); small.width = cw; small.height = ch; const sg = small.getContext("2d"); sg.drawImage(mc, 0, 0, cw, ch); const m = sg.getImageData(0, 0, cw, ch).data; let u = new Float32Array(cw * ch);
    for (let it = 0; it < 2600; it++) for (let y = 1; y < ch - 1; y++) for (let x = 1 + ((y + it) & 1); x < cw - 1; x += 2) { const i = y * cw + x; if (m[i * 4 + 3] > 100) u[i] += 1.85 * ((u[i - 1] + u[i + 1] + u[i - cw] + u[i + cw] + 1) / 4 - u[i]); }
    const [, fg] = mk(); fg.fillStyle = "#808080"; fg.fillRect(0, 0, w, h); frame(fg); fg.lineCap = "round"; for (const [d, wd, a, bl] of folds) { fg.filter = `blur(${bl * S}px)`; fg.lineWidth = wd; fg.strokeStyle = a > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${-a})`; fg.stroke(new Path2D(d)); } const F = fg.getImageData(0, 0, w, h).data;
    const H = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const cx = Math.min(cw - 2, Math.max(0, x / K - .5)), cy = Math.min(ch - 2, Math.max(0, y / K - .5)), i = Math.floor(cx), j = Math.floor(cy), a = cx - i, b = cy - j, q = j * cw + i; const v = (u[q] * (1 - a) + u[q + 1] * a) * (1 - b) + (u[q + cw] * (1 - a) + u[q + cw + 1] * a) * b; H[y * w + x] = Math.sqrt(Math.max(0, v)) * K * puff + (F[(y * w + x) * 4] - 128) * .28 + (vn(x / 70, y / 60) - .5) * 4 + (vn(x / 13 + 9, y / 11) - .5) * .9; }
    // smooth
    const B = new Float32Array(H); for (let k = 0; k < 3; k++) { for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x; B[i] = (H[i] * 2 + H[i - 2] + H[i + 2] + H[i - 2 * w] + H[i + 2 * w]) / 6; } H.set(B); }
    const [oc, og] = mk(), im = og.createImageData(w, h), M = mg.getImageData(0, 0, w, h).data; const L = [-.42, -.66, .62];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!M[i * 4 + 3]) continue; let nx = (H[i - 1] - H[i + 1]) / 2, ny = (H[i - w] - H[i + w]) / 2, nz = 1.15; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; const nap = (P[(x * 7919 + y * 104729) & 65535] - .5) * .16 + (vn(x / 2.2, y / 4.2) - .5) * .2 ; const dif = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2] + .35) / 1.35); const sheen = Math.pow(1 - nz, 2.2) * (.35 + .65 * Math.max(0, -ny * .7 - nx * .5 + .3)); let v = (.34 + .92 * dif * dif + nap * (.3 + dif * .5)) * tone; const r = 200 * v + 105 * sheen, g = 14 * v + 26 * sheen + 9 * v * v, b = 18 * v + 28 * sheen; im.data.set([r, g, b, M[i * 4 + 3]], i * 4); } og.putImageData(im, 0, 0); return oc; }
  const cone = "M-70 4C-74 -36 -52 -78 -12 -90C20 -98 54 -82 66 -46C71 -28 73 -12 72 8Z";
  const tail = "M-8 -84C22 -104 74 -100 98 -66C114 -42 122 -8 121 30C116 34 106 34 101 30C100 6 94 -16 80 -34C66 -52 34 -56 -8 -84Z";
  const A = cloth(cone, [["M10 -2C12 -20 26 -38 48 -44", 9, -.5, 4], ["M-16 -2C-14 -28 4 -50 30 -56", 8, -.3, 5], ["M-2 0C0 -24 16 -44 40 -50", 8, .4, 4], ["M30 2C32 -12 42 -24 56 -30", 8, .35, 4], ["M-56 -20C-54 -48 -36 -68 -12 -76", 12, .3, 7]], .5, 1);
  const T = cloth(tail, [["M12 -84C44 -90 74 -76 90 -44", 8, -.42, 4], ["M20 -72C48 -72 72 -58 86 -32", 7, .35, 4], ["M98 -52C108 -30 112 -4 112 26", 6, .3, 4], ["M88 -40C100 -22 104 4 105 26", 5, -.35, 3]], .62, 1.05);
  const strand = (x, y, dx, dy, len, wd, col, stray = 1) => { const bx = x + dx * len * .55 + bt(-1.2, 1.2) * stray, by = y + dy * len * .55 + bt(-1.2, 1.2) * stray, ex = x + dx * len + bt(-1.6, 1.6) * stray, ey = y + dy * len + bt(-1, 2.2) * stray, nx = -dy * wd / 2, ny = dx * wd / 2; g.fillStyle = col; g.beginPath(); g.moveTo(x - nx, y - ny); g.quadraticCurveTo(bx - nx * .8, by - ny * .8, ex, ey); g.quadraticCurveTo(bx + nx * .8, by + ny * .8, x + nx, y + ny); g.fill(); };
  const Tf = (() => { const [t2, g2] = mk(); g2.drawImage(T, 0, 0); g2.globalCompositeOperation = "destination-out"; frame(g2); const fade = g2.createLinearGradient(-8, -88, 36, -72); fade.addColorStop(0, "#000"); fade.addColorStop(1, "transparent"); g2.fillStyle = fade; g2.fillRect(-120, -140, 300, 200); return t2; })();
  const [out, g] = mk();
  // shadow on the S
  g.setTransform(S, 0, 0, S, -X0 * S, -Y0 * S); g.save(); g.clip(new Path2D(sd)); g.translate(82, -209); g.rotate(-11 * Math.PI / 180); g.filter = `blur(${3 * S}px)`; g.lineWidth = 32; g.lineCap = "round"; g.strokeStyle = "rgba(0,0,0,.75)"; g.stroke(new Path2D("M-72 34Q0 12 74 32")); g.restore(); g.filter = "none";
  // a dark rim so it reads on any background
  g.setTransform(1, 0, 0, 1, 0, 0); g.save(); g.shadowColor = "rgba(8,6,14,.9)"; g.shadowBlur = 2.2 * S; for (let k = 0; k < 3; k++) { g.drawImage(A, 0, 0); g.drawImage(Tf, 0, 0); } g.restore();
  const plush = (src, flow, n) => { const D = src.getContext("2d").getImageData(0, 0, w, h).data, R = []; for (let i = 0; i < n; i++) { const x = Math.floor(rnd() * w), y = Math.floor(rnd() * h), k = (y * w + x) * 4; if (D[k + 3] > 60) R.push([x / S, y / S, D[k], D[k + 1], D[k + 2], D[k + 3] / 319]); } R.sort((a, b) => a[1] - b[1]); g.setTransform(S, 0, 0, S, 0, 0); for (const [x, y, cr, cg, cb, ca] of R) { const [fx, fy] = flow(x, y), c = (vn(x / 14, y / 12) - .5) * .9, dx = fx + c * -fy, dy = fy + c * fx, l = Math.hypot(dx, dy), m = 1.04 + (vn(x / 3 + 60, y / 3) - .5) * .16 + bt(-.13, .15); strand(x, y, dx / l, dy / l, bt(2.6, 5), bt(.4, .8), `rgba(${Math.min(255, cr * m + 6)},${cg * m + (m > 1.15 ? 8 : 0)},${cb * m + (m > 1.15 ? 8 : 0)},${ca})`, .5); } };
  g.drawImage(A, 0, 0); plush(A, (x) => [(x - 95) / 90, 1], 60000); // hairs hang down and fan out
  // the tail's shadow on the cone
  { const [sc, s2] = mk(); s2.shadowColor = "rgba(30,0,4,.95)"; s2.shadowBlur = 5 * S; s2.shadowOffsetX = -.5 * S; s2.shadowOffsetY = 5 * S; s2.drawImage(T, 0, 0); s2.globalCompositeOperation = "destination-in"; s2.shadowColor = "transparent"; s2.drawImage(A, 0, 0); const [m2, g2] = mk(); g2.drawImage(sc, 0, 0); g2.globalCompositeOperation = "destination-out"; const fade = g2.createLinearGradient(20 * S, 0, 85 * S, 0); fade.addColorStop(0, "#000"); fade.addColorStop(1, "transparent"); g2.fillStyle = fade; g2.fillRect(0, 0, w, h); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(m2, 0, 0); }
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(Tf, 0, 0); plush(Tf, (x) => (x < 150 ? [1, (x - 126) / 40] : [.2, 1]), 60000); // along the tail, then down it
  // fur
  frame(g); g.lineCap = "round";
  const sp = (t) => { const a = [-76, 13], c = [0, -9], b = [76, 11], u = 1 - t; const dx = 2 * u * (c[0] - a[0]) + 2 * t * (b[0] - c[0]), dy = 2 * u * (c[1] - a[1]) + 2 * t * (b[1] - c[1]), l = Math.hypot(dx, dy); return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1], -dy / l, dx / l, dx / l, dy / l]; };
  const tint = (v) => { v = Math.max(0, Math.min(1, v)); const a = [118, 122, 164], b = [206, 209, 232], c = [255, 252, 245]; const m = (p, q, t) => p.map((z, i) => Math.round(z + (q[i] - z) * t)); return `rgb(${v < .5 ? m(a, b, v * 2) : m(b, c, v * 2 - 1)})`; };
  const ball = (px, py, R, n, len) => { g.save(); g.shadowColor = "rgba(10,4,16,.8)"; g.shadowBlur = 3 * S; g.shadowOffsetY = 1.5 * S; g.fillStyle = "#bdbbd0"; g.beginPath(); g.arc(px, py, R * .92, 0, 7); g.fill(); g.restore(); const L = []; for (let i = 0; i < n; i++) { const a = rnd() * 6.283, q = Math.sqrt(rnd()); L.push([Math.cos(a) * q, Math.sin(a) * q, q]); } L.sort((a, b) => b[2] - a[2]); for (const [x, y, q] of L) { const nz = Math.sqrt(1 - q * q), lit = .14 + .9 * Math.max(0, x * -.42 + y * -.66 + nz * .62) + (vn(x * 4 + 20, y * 4 + 20) - .5) * .5 + bt(-.1, .1); const l = Math.hypot(x, y) || 1; strand(px + x * R * .86, py + y * R * .86, x / l * q + bt(-.35, .35), y / l * q + bt(-.35, .35) + .15, len * bt(.6, 1.1), bt(.35, .8), tint(lit)); } };
  g.save(); g.shadowColor = "rgba(10,4,16,.85)"; g.shadowBlur = 3 * S; g.shadowOffsetY = 1.5 * S; g.strokeStyle = "#bdbbd0"; g.lineCap = "butt"; g.lineWidth = 38; g.stroke(new Path2D("M-69 12Q0 -9 69 10")); g.shadowColor = "transparent"; g.strokeStyle = "#ecebf2"; g.lineCap = "round"; g.lineWidth = 27; g.stroke(new Path2D("M-69 12Q0 -9 69 10")); g.restore();
  const L = []; for (let i = 0; i < 40000; i++) { const t = bt(-.035, 1.035), v = bt(-1, 1); L.push([t, v]); } L.sort((a, b) => b[1] + b[0] * .02 - a[1] - a[0] * .02); for (const [t, v] of L) { const [x, y, nx, ny, tx, ty] = sp(t), edge = Math.max(0, Math.abs(2 * t - 1) - .84) / .23, R = (23.5 + Math.sin(t * 9 + 1) * .8) * Math.sqrt(1 - .62 * edge * edge), nz = Math.sqrt(1 - v * v * .98), lit = .13 + .92 * Math.max(0, v * -.6 + nz * .62) - .12 * Math.max(0, t - .55) + (vn(t * 24 + 3, v * 2 + 5) - .5) * .42 + (vn(t * 60 + 9, v * 4 + 5) - .5) * .2 + bt(-.09, .09); const lean = (vn(t * 22, v * 1.6 + 40) - .5) * 1.2, away = v + .45, end = Math.sign(t - .5) * 1.5 * edge; const dx = nx * away + tx * (lean + end + .25 * (1 - edge)), dy = ny * away + ty * (lean + end + .25 * (1 - edge)), l = Math.hypot(dx, dy) || 1; strand(x + nx * v * R * .86, y + ny * v * R * .86, dx / l, dy / l, bt(6, 10) * (.5 + .5 * Math.min(1, Math.abs(away))), bt(.35, .85), tint(lit)); }
  ball(113, 43, 25, 20000, 6.5);
  return out.toDataURL("image/png"); };

/** Settled snow along the top edge of a plate: soft, a little grainy, higher where it drifted. Runs in the page. */
const snow = ({ width, drifts, start }) => {
  const S = 4, w = width * S, h = 18 * S, LINE = 10;
  let seed = start; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const P = Array.from({ length: 65536 }, () => rnd());
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), q = (m, n) => P[((m & 255) << 8) | (n & 255)]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; };
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"), im = g.createImageData(w, h);
  const edges = Array.from({ length: w }, (_, px) => {
    const x = px / S, t = x / width, end = Math.min(1, Math.min(x + 0.4, width - x + 0.4) / 9) ** 0.42;
    const up = 2.6 + vn(x / 17, 3) * 2.2 + vn(x / 5, 8) * 0.7 + drifts.reduce((sum, [at, high, wide]) => sum + high * Math.exp(-(((t - at) / wide) ** 2)), 0);
    const down = 1.6 + vn(x / 13, 20) * 2.4 + Math.max(0, vn(x / 9, 31) - 0.66) * 7;
    return [LINE - Math.min(9, up) * end, LINE + down * end];
  });
  for (let px = 0; px < w; px++) for (let py = 0; py < h; py++) {
    const y = py / S, [a, b] = edges[px], rough = (P[(px * 7919 + py * 104729) & 65535] - 0.5) * 0.9 + (vn(px / 3, py / 3) - 0.5) * 0.9;
    const inside = Math.min(y - a, b - y) + rough * 0.6; const alpha = Math.max(0, Math.min(1, inside / 0.7 + 0.35)); if (!alpha) continue;
    const slope = (edges[Math.min(w - 1, px + 6)][0] - edges[Math.max(0, px - 6)][0]) / 3, t = Math.max(0, Math.min(1, (y - a) / Math.max(3, b - a)));
    const light = 1 - 0.36 * t ** 1.6 - Math.max(0, slope) * 0.14 + (vn(px / 9, py / 7) - 0.5) * 0.1 + (P[(px * 31 + py * 6007) & 65535] - 0.5) * 0.07;
    im.data.set([252 * light, 253 * (light + 0.02), 255 * (light + 0.08), 255 * alpha], (py * w + px) * 4);
  }
  g.putImageData(im, 0, 0);
  const o = document.createElement("canvas"); o.width = w; o.height = h; const q = o.getContext("2d"); q.shadowColor = "rgba(3,4,14,.6)"; q.shadowBlur = 1.6 * S; q.shadowOffsetY = 0.9 * S; q.drawImage(c, 0, 0);
  return o.toDataURL("image/png");
};

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
const save = (url, name, width) => sharp(Buffer.from(url.split(",")[1], "base64")).resize(width).webp({ quality: 86, alphaQuality: 92, effort: 6 }).toFile(`public/season/${name}.webp`);
await save(await page.evaluate(draw, letter), "santa-hat", 584);
await save(await page.evaluate(snow, { width: 212, drifts: [[0.08, 5, 0.09], [0.6, 2.4, 0.13], [0.94, 5, 0.08]], start: 23 }), "snow-menu", 636);
await save(await page.evaluate(snow, { width: 370, drifts: [[0.04, 5, 0.06], [0.36, 2.6, 0.09], [0.78, 3.2, 0.07], [0.98, 4.6, 0.045]], start: 41 }), "snow-bar", 1110);
await browser.close();
