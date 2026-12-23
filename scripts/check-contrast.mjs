// WCAG contrast check (npm run check:contrast) for the colors the site uses: reads the tokens from globals.css and
// src/app/look/*.css, so a changed color is checked as it is. Exits with an error if any pair is too low.
// 4.5:1 for text, 3:1 for icons, outlines and large bold text.
import { readFileSync } from "node:fs";
const read = (path) => readFileSync(new URL("../src/app/" + path, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const SKIN = ':root[data-skin="melee"] {';

/** The custom properties written directly in every block that starts with `start` (nested rules left out). */
function tokens(css, start) {
  const out = {};
  for (let at = css.indexOf(start); at !== -1; at = css.indexOf(start, at + 1)) {
    let depth = 1, own = "";
    for (let i = at + start.length; i < css.length && depth > 0; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
      else if (depth === 1) own += css[i];
    }
    for (const m of own.matchAll(/--([a-z0-9-]+):\s*([^;]+)/gi)) out[m[1]] = m[2].trim();
  }
  return out;
}
const files = { surfaces: read("look/surfaces.css"), nav: read("look/nav.css"), stats: read("look/stats.css"), learn: read("look/learn.css"), social: read("look/social.css"), arcade: read("look/arcade.css") };
const globals = read("globals.css");
const t = Object.assign({}, tokens(globals, SKIN), ...Object.values(files).map((css) => tokens(css, SKIN)));
const board = { ...t, ...tokens(globals, "@utility board {"), ...tokens(files.surfaces, ':root[data-skin="melee"] .board {') };

/** A token's color as [r, g, b], see-through ones blended over `under`. */
function color(name, set = t, under = [0, 0, 0]) {
  const value = name.startsWith("#") ? name : set[name];
  if (!value) throw new Error(`No color token --${name}: rename it here too.`);
  const ref = value.match(/^var\(--([a-z0-9-]+)\)$/i);
  if (ref) return color(ref[1], set, under);
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
  const rgb = value.match(/^rgb\((\d+)[ ,]+(\d+)[ ,]+(\d+)(?:\s*\/\s*([\d.]+))?\)$/);
  if (rgb) return mix([1, 2, 3].map((i) => Number(rgb[i])), under, Number(rgb[4] ?? 1));
  throw new Error(`Can't read --${name}: ${value}`);
}
/** `a` over (or mixed into) `b` by a share of 0 to 1. */
function mix(a, b, share) {
  return a.map((v, i) => v * share + b[i] * (1 - share));
}
function lum(c) {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** oklch(L C H) as sRGB: the Arcade's tones keep a game color's hue at one depth. */
function oklch(L, C, H) {
  const a = C * Math.cos(H), b = C * Math.sin(H);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => Math.min(1, Math.max(0, v))).map((v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
}
function hue(c) {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s);
}

let low = 0;
const quiet = !process.argv.includes("--all");
function check(label, fg, bg, min = 4.5) {
  const r = ratio(fg, bg), ok = r >= min;
  if (!ok) low++;
  if (!ok || !quiet) console.log(`${ok ? "ok  " : "LOW "} ${r.toFixed(2)}:1  ${label} (needs ${min})`);
  count++;
}
let count = 0;
const white = [255, 255, 255];

// Words on each flat surface.
for (const bg of ["background", "plane-1", "card-bg", "panel", "surface", "plane-2", "plane-3", "inset"]) {
  const under = color(bg);
  for (const fg of ["foreground", "muted", "brand", "danger", "success", "warning"]) check(`${fg} on ${bg}`, color(fg), under);
}
for (const fg of ["player-2", "like", "repost"]) for (const bg of ["background", "card-bg", "plane-2"]) check(`${fg} on ${bg}`, color(fg), color(bg));
check("placeholder in a field", color("placeholder"), color("field"));
check("field outline on a card", color("field-edge"), color("field"), 3);

// Buttons, chips and what's picked.
for (const bg of ["action", "action-hi"]) check(`white on ${bg}`, white, color(bg), bg === "action" ? 4.5 : 3);
for (const bg of ["select", "select-hi", "brand", "brand-hover"]) check(`on-select on ${bg}`, color("on-select"), color(bg));
for (const bg of ["btn-quiet", "btn-quiet-hi"]) check(`foreground on ${bg}`, color("foreground"), color(bg));
check("dark words on the light button", color("background"), color("btn-light"));

// Game badges (look/icons.css: 72% of the game's color with white, on a 15% tint) and game slabs (look/learn.css).
const games = ["melee", "ultimate", "pplus", "smash64", "brawl", "smash4"];
for (const g of games) {
  check(`${g} badge`, mix(color(g), white, 0.72), mix(color(g), color("plane-1"), 0.15));
  check(`${g} color on the page`, color(g), color("background"));
  const slab = g === "melee" ? color(files.learn.match(/\[data-game="melee"\] \{ --game-slab: (#[0-9a-f]{6})/)[1]) : mix(color(g), color("plane-1"), 0.24);
  check(`foreground on the ${g} slab`, color("foreground"), slab);
  check(`muted on the ${g} slab`, color("muted"), slab, 3);
}
// Tints behind messages and results: bg-success/10 and /15 and the like.
for (const c of ["brand", "success", "warning", "danger"]) for (const a of [0.1, 0.15]) check(`${c} on its ${a * 100}% tint`, color(c), mix(color(c), color("card-bg"), a));

// Places, charts and chat.
for (const m of ["metal-1", "metal-2", "metal-3"]) check(`dark number on ${m}`, color("on-select"), color(m));
check("chart bars on a card", color("chart"), color("card-bg"), 3);
check("white on your own message", white, color("bubble-mine"));

// The scoreboard: its own plate and buttons.
for (const fg of ["muted", "brand", "danger", "success", "warning", "player-2"]) check(`${fg} on a board`, color(fg, board), color("board"));
check("white on a board", white, color("board"));
for (const bg of ["surface", "surface-2", "btn-quiet", "btn-quiet-hi"]) check(`white on a board's ${bg}`, white, color(bg, board));
check("muted on a board's surface", color("muted", board), color("surface", board));

// The Arcade: white on each game's deep tone (look/arcade.css works it out from the game's own color).
const [, L, C] = files.arcade.match(/--tone:\s*oklch\(from var\(--tile\) ([\d.]+) ([\d.]+) h\)/);
const tiles = new Set(readFileSync(new URL("../src/components/arcade/ArcadeArt.tsx", import.meta.url), "utf8").match(/(?:color|flat): "#[0-9a-f]{6}"/gi).map((s) => s.slice(-8, -1)));
for (const tile of tiles) check(`white on the Arcade tone of ${tile}`, white, oklch(Number(L), Number(C), hue(color(tile))));

console.log(`${count} color pairs checked${quiet ? " (--all lists them)" : ""}.`);
if (low) {
  console.error(`${low} color pair(s) are below the WCAG minimum.`);
  process.exit(1);
}
