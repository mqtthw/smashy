// Draws the New Year party hat for the logo's S, public/season/party-hat.webp, in Chrome: a cone of striped felt lit from
// the top left, with a tinsel pom-pom and trim drawn strand by strand. All original, like tools/seasons/christmas.mjs.
//   node tools/seasons/newyear.mjs
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";

const letter = readFileSync("src/components/Logo.tsx", "utf8").match(/id=\{`\$\{id\}-s`\} d="([^"]+)"/)[1];

/** In the logo's own units (292 x 200 of them, 4 pixels each), the same frame as the Santa hat. Runs in the page. */
const draw = ([letter, colors]) => {
  const S = 4;
  const w = 292 * S;
  const h = 200 * S;
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const between = (a, b) => a + rnd() * (b - a);
  const layer = () => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return [c, c.getContext("2d")];
  };
  /** Where the hat stands: the middle of its opening, leaning left. */
  const LEAN = -0.24;
  const AT = [90, -203];
  const frame = (g) => {
    g.setTransform(S, 0, 0, S, 42 * S, 337 * S);
    g.translate(...AT);
    g.rotate(LEAN);
  };
  const P = Array.from({ length: 65536 }, () => rnd());
  const noise = (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const a = x - i;
    const b = y - j;
    const s = a * a * (3 - 2 * a);
    const t = b * b * (3 - 2 * b);
    const q = (m, n) => P[((m & 255) << 8) | (n & 255)];
    return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t;
  };

  // The cone: how high, and the opening's two half-widths.
  const H = 102;
  const RX = 58;
  const RY = 14;
  const point = (down, angle) => [RX * down * Math.sin(angle), -H * (1 - down) + RY * down * Math.cos(angle)];
  /** Which stripe, how lit: the felt's color at a place on the cone. */
  const felt = (down, angle, grain) => {
    const at = (angle / Math.PI + down * 1.15 + 9.1) * 2.1;
    const part = at - Math.floor(at);
    const edge = Math.min(part, 1 - part, Math.abs(part - 0.5)) / 0.012;
    const [one, two] = part < 0.5 ? [colors[0], colors[1]] : [colors[1], colors[0]];
    const mix = Math.min(1, edge * 0.5 + 0.5);
    // Lit from the top left, a little light back from the right edge, and darker where the pom-pom and trim shade it.
    const side = Math.cos(angle + 0.62);
    const light = 0.36 + 0.8 * Math.max(0, side) ** 1.25 + 0.16 * Math.max(0, Math.sin(angle)) ** 6;
    const shade = Math.min(1, 0.45 + down * 2.4) * (1 - 0.34 * Math.max(0, down - 0.8) * 5);
    const v = light * shade * (1 + grain);
    return one.map((c, i) => Math.min(255, (c * mix + two[i] * (1 - mix)) * v));
  };
  const [cone, cg] = layer();
  const image = cg.createImageData(w, h);
  const cos = Math.cos(-LEAN);
  const sin = Math.sin(-LEAN);
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const X = px / S - 42 - AT[0];
      const Y = py / S - 337 - AT[1];
      const x = X * cos - Y * sin;
      const y = X * sin + Y * cos;
      if (y < -H - 1 || y > RY + 1 || Math.abs(x) > RX + 1) continue;
      let down = Math.min(1, Math.max(0.001, (y + H) / H));
      for (let i = 0; i < 12; i++) down = (y + H - RY * down * Math.sqrt(Math.max(0, 1 - (x / (RX * down)) ** 2))) / H;
      const u = x / (RX * down);
      const inside = Math.min((1 - Math.abs(u)) * RX * down, (1 - down) * H + 0.5);
      if (!(inside > -0.4) || down <= 0) continue;
      const angle = Math.asin(Math.max(-1, Math.min(1, u)));
      const grain = (P[(px * 7919 + py * 104729) & 65535] - 0.5) * 0.16 + (noise(px / 2.6, py / 2.6) - 0.5) * 0.24 + (noise(px / 26, py / 22) - 0.5) * 0.16;
      image.data.set([...felt(down, angle, grain), 255 * Math.min(1, (inside + 0.4) / 0.6)], (py * w + px) * 4);
    }
  cg.putImageData(image, 0, 0);

  const [out, g] = layer();
  const strand = (x, y, dx, dy, length, width, color, stray) => {
    const bx = x + dx * length * 0.55 + between(-1, 1) * stray;
    const by = y + dy * length * 0.55 + between(-1, 1) * stray;
    const ex = x + dx * length + between(-1.6, 1.6) * stray;
    const ey = y + dy * length + between(-1, 2) * stray;
    const nx = (-dy * width) / 2;
    const ny = (dx * width) / 2;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x - nx, y - ny);
    g.quadraticCurveTo(bx - nx, by - ny, ex, ey);
    g.quadraticCurveTo(bx + nx, by + ny, x + nx, y + ny);
    g.fill();
  };

  // Its shadow on the letter.
  g.setTransform(S, 0, 0, S, 42 * S, 337 * S);
  g.save();
  g.clip(new Path2D(letter));
  g.translate(...AT);
  g.rotate(LEAN);
  g.filter = `blur(${3 * S}px)`;
  g.fillStyle = "rgba(0,0,0,.8)";
  g.beginPath();
  g.ellipse(5, 14, RX + 6, 20, 0, 0, 7);
  g.fill();
  g.restore();
  // A dark rim, so it reads on any background.
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.save();
  g.shadowColor = "rgba(8,6,14,.9)";
  g.shadowBlur = 2.2 * S;
  for (let i = 0; i < 3; i++) g.drawImage(cone, 0, 0);
  g.restore();
  g.drawImage(cone, 0, 0);
  // The felt's own fuzz, very short.
  frame(g);
  for (let i = 0; i < 26000; i++) {
    const down = Math.sqrt(rnd());
    const angle = Math.asin(between(-1, 1));
    const [x, y] = point(down, angle);
    const [r, gr, b] = felt(down, angle, between(-0.12, 0.2));
    const out = Math.abs(Math.sin(angle)) ** 6 * Math.sign(angle);
    const l = Math.hypot(out + 0.25, 1);
    strand(x, y, (out + between(-0.5, 0.5)) / l, between(0.2, 1) / l, between(1, 2.3), between(0.25, 0.5), `rgba(${r},${gr},${b},.75)`, 0.3);
  }

  // Tinsel: thin strips of foil, each catching the light or not.
  const foil = (lit) => {
    const flash = rnd() < 0.09 ? 0.45 : 0;
    const v = Math.max(0, Math.min(1, lit + between(-0.26, 0.26) + flash));
    const stops = colors[2];
    const at = v * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(at));
    return `rgb(${stops[i].map((c, n) => Math.round(c + (stops[i + 1][n] - c) * (at - i)))})`;
  };
  // The trim round the opening: the front of the ring only.
  g.save();
  g.shadowColor = "rgba(10,4,16,.85)";
  g.shadowBlur = 3 * S;
  g.shadowOffsetY = 1.5 * S;
  g.strokeStyle = foil(0.3);
  g.lineWidth = 13;
  g.lineCap = "round";
  g.beginPath();
  g.ellipse(0, -1, RX, RY, 0, 0.02, Math.PI - 0.02);
  g.stroke();
  g.restore();
  const trim = [];
  for (let i = 0; i < 11000; i++) trim.push([between(-0.06, Math.PI + 0.06), between(-1, 1)]);
  trim.sort((a, b) => b[1] - a[1]);
  for (const [a, v] of trim) {
    const x = Math.cos(a) * RX;
    const y = Math.sin(a) * RY - 1 + v * 6.5;
    const dx = Math.cos(a) * 0.7 + between(-0.75, 0.75);
    const dy = v * 1.1 + between(-0.5, 0.6);
    const l = Math.hypot(dx, dy) || 1;
    const lit = 0.2 + 0.62 * Math.max(0, -v * 0.6 + 0.62 * Math.sqrt(1 - v * v)) + 0.16 * -Math.cos(a) + (noise(a * 9, v * 2 + 7) - 0.5) * 0.35;
    strand(x, y, dx / l, dy / l, between(3.5, 8), between(0.55, 1.15), foil(lit), 0.8);
  }
  // The pom-pom on the tip.
  const R = 19;
  const py = -H + 1;
  g.save();
  g.shadowColor = "rgba(10,4,16,.8)";
  g.shadowBlur = 3 * S;
  g.shadowOffsetY = 1.5 * S;
  g.fillStyle = foil(0.3);
  g.beginPath();
  g.arc(0, py, R * 0.6, 0, 7);
  g.fill();
  g.restore();
  const pom = [];
  for (let i = 0; i < 6500; i++) {
    const a = rnd() * 6.283;
    const q = Math.sqrt(rnd());
    pom.push([Math.cos(a) * q, Math.sin(a) * q, q]);
  }
  pom.sort((a, b) => b[2] - a[2]);
  for (const [x, y, q] of pom) {
    const lit = 0.12 + 0.86 * Math.max(0, x * -0.5 + y * -0.6 + Math.sqrt(1 - q * q) * 0.6) + (noise(x * 4 + 20, y * 4 + 20) - 0.5) * 0.4;
    const dx = x + between(-0.4, 0.4);
    const dy = y + between(-0.4, 0.4) + 0.08;
    const l = Math.hypot(dx, dy) || 1;
    strand(x * R * 0.6, py + y * R * 0.6, (dx / l) * (0.35 + 0.65 * q), (dy / l) * (0.35 + 0.65 * q), between(5, 10.5), between(0.5, 1.1), foil(lit), 0.7);
  }
  return out.toDataURL("image/png");
};

const GOLD = [[74, 38, 10], [158, 92, 20], [226, 160, 44], [255, 214, 110], [255, 247, 214]];
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
const url = await page.evaluate(draw, [letter, [[44, 108, 226], [250, 243, 228], GOLD]]);
await sharp(Buffer.from(url.split(",")[1], "base64")).resize(584).webp({ quality: 86, alphaQuality: 92, effort: 6 }).toFile("public/season/party-hat.webp");
await browser.close();
