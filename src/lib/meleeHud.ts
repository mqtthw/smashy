// Melee's own HUD (round 1045, Matthew OK'd "a Melee-style HUD (damage digits/colour, stock icons)" from his disc):
// each player's damage in the game's digits, tinted as the game tints them, their stock icons in the costume they
// picked, and their name, along the bottom of the picture. The pictures come from IfAll.dat
// (tools/melee-disc/build-hud.mjs: public/outlines/melee/hud/, kept out of the public copy, where plain text shows).
import { gameFile } from "./gameFiles";

/**
 * The colour the game gives the damage digits (decomp ifstatus.c, colours read from main.dol at 0x804D57A8): white at
 * 0%, blending evenly to (80, 0, 0) at 300% and past. It's multiplied into the white digits; their black edge stays.
 */
export function damageColour(percent: number): [number, number, number] {
  const k = Math.max(0, Math.min(300, Math.floor(percent))) / 300;
  return [Math.round(255 + (80 - 255) * k), Math.round(255 * (1 - k)), Math.round(255 * (1 - k))];
}

/** The game's external character number (Slippi's characterId) for an internal one (the replay's per-frame kind). */
export const EXTERNAL_OF = [8, 2, 0, 1, 4, 5, 6, 19, 11, 12, 14, 14, 13, 16, 17, 15, 10, 7, 9, 18, 21, 22, 20, 24, 3, 25, 23];

/**
 * Where a stock icon is in stocks.png (26 columns, 6 costume rows): the game's frame rule (decomp gm_80168B34) is the
 * character's external number, one less after Sheik, with Zelda and Sheik sharing 18 unless Sheik's form is in play
 * (internal kind 7: 25); the costume picks the row.
 */
export function stockCell(external: number, internalKind: number, costume: number): [col: number, row: number] {
  if (external < 0) external = EXTERNAL_OF[internalKind] ?? 0; // a clip saved before round 1045
  const col = external === 18 || external === 19 ? (internalKind === 7 ? 25 : 18) : external > 19 ? external - 1 : external;
  return [Math.max(0, Math.min(25, col)), Math.max(0, Math.min(5, costume))];
}

const images = new Map<string, HTMLImageElement>();
function hudImage(name: string): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  let img = images.get(name);
  if (!img) {
    img = new Image();
    img.src = gameFile(`hud/${name}`);
    images.set(name, img);
  }
  return img.complete && img.naturalWidth ? img : null;
}

export type HudPlayer = {
  name: string; percent: number; stocks: number; present: boolean; external: number; kind: number; costume: number; ink: string;
  /** Hit: frames since the damage went up (0 = that frame) and by how much (round 1056: the digits shake). */
  shake?: { age: number; damage: number } | null;
  /** KO'd: frames since the stock was lost and the damage they had (the digits fly off). */
  ko?: { age: number; percent: number } | null;
  /** In a KO's own states (dying, waiting to come back), when the game no longer shows their damage. */
  out?: boolean;
  /** A number of the player's own, so the shake's random numbers differ from player to player. */
  seed?: number;
};

/**
 * Where the damage's pieces sit (round 1056), in the HUD's own units across: IfAll.dat's DmgNum model (hundreds at
 * -4.68, tens -1.53, ones 1.62, the % sign at 5.04 and 0.67 lower), each "1" pulling the pieces either side of it in
 * by 0.5069 (ifstatus.c). Hundreds and tens are left out when they'd be a leading zero. [digit or 10 for %, x, y].
 */
export function damageLayout(percent: number): [number, number, number][] {
  const p = Math.max(0, Math.min(999, Math.floor(percent)));
  const h = Math.floor(p / 100);
  const t = Math.floor((p % 100) / 10);
  const o = p % 10;
  const ones = o === 1 ? 0.5069 : 0;
  const tens = t === 1 ? 0.5069 : 0;
  const hund = h === 1 ? 0.5069 : 0;
  const out: [number, number, number][] = [];
  if (h) out.push([h, -4.68 + ones + tens + hund, 0]);
  if (h || t) out.push([t, -1.53 + ones + tens, 0]);
  out.push([o, 1.62, 0], [10, 5.041 - ones, -0.667]);
  return out;
}

/** A random number 0-1 fixed by its inputs (the shake looks the same each time a frame is drawn). */
function seeded(a: number, b: number, c: number): number {
  let h = Math.imul(a + 1, 73856093) ^ Math.imul(b + 7, 19349663) ^ Math.imul(c + 13, 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * How far each piece of the damage is moved on a frame (HUD units, y up), as the game moves them (ifstatus.c):
 * - Hit: for 9 frames from the hit each piece jumps to a random spot, by 0.1014 x the damage (0.1014 to 1.5207) plus
 *   0.2028 away from where it sits (ifStatus_802F4B84).
 * - KO'd: each flies off with its own speed, 0.30-0.91 left or right and 1.22-2.03 up, falling 0.2028 a frame
 *   (ifStatus_PercentOnDeathAnimationThink: speeds are picked on the first frame, moving from the next).
 */
export function damageOffset(p: Pick<HudPlayer, "shake" | "ko" | "seed">, piece: number): [number, number] {
  const seed = p.seed ?? 0;
  if (p.ko) {
    const t = Math.max(0, p.ko.age - 1);
    if (!t) return [0, 0];
    const vx = (0.6083 * seeded(seed, piece, 7001) + 0.3041) * (seeded(seed, piece, 7003) < 0.5 ? -1 : 1);
    const vy = 0.811 * seeded(seed, piece, 7002) + 1.2165;
    const x = Math.max(-100, Math.min(100, vx * t));
    const y = vy * t - (0.2028 * t * (t - 1)) / 2;
    return [x, Math.max(-100, y)];
  }
  if (p.shake && p.shake.age >= 0 && p.shake.age <= 8) {
    const mag = Math.max(0.1014, Math.min(1.5207, 0.1014 * p.shake.damage));
    const away = (v: number) => (v < 0 ? v - 0.2028 : v + 0.2028);
    const a = p.shake.age;
    return [away(mag * 2 * (seeded(seed, piece, a * 2) - 0.5)), away(mag * 2 * (seeded(seed, piece, a * 2 + 1) - 0.5))];
  }
  return [0, 0];
}

const tintedSheets = new Map<string, HTMLCanvasElement>();
/** The game's digits sheet tinted to a damage colour (the black edge stays black), kept for reuse. */
function tintedDigits(colour: [number, number, number]): HTMLCanvasElement | null {
  const digits = hudImage("digits.png");
  if (!digits || typeof document === "undefined") return null;
  const key = colour.join(",");
  const hit = tintedSheets.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = digits.width;
  c.height = digits.height;
  const g = c.getContext("2d")!;
  g.drawImage(digits, 0, 0);
  g.globalCompositeOperation = "multiply";
  g.fillStyle = `rgb(${key})`;
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(digits, 0, 0);
  if (tintedSheets.size > 400) tintedSheets.clear();
  tintedSheets.set(key, c);
  return c;
}

/** The damage in the game's digits and layout, `h` pixels tall, centred on `cx`; false when the digits haven't loaded. */
function drawDamage(ctx: CanvasRenderingContext2D, p: HudPlayer, percent: number, cx: number, top: number, h: number): boolean {
  const sheet = tintedDigits(damageColour(percent));
  if (!sheet) return false;
  const px = h / 36; // pixels per pixel of the digit pictures
  const unit = (25 / 3.15) * px; // pixels per HUD unit: the pictures' digits are 25 apart where the game's are 3.15
  damageLayout(percent).forEach(([d, x, y], i) => {
    const [ox, oy] = damageOffset(p, i);
    const gx = cx + (x + ox - 0.18) * unit;
    const gy = top - (y + oy) * unit;
    if (d === 10) ctx.drawImage(sheet, 320, 12, 32, 24, gx - 19 * px, gy + 14 * px, 22 * px, 17 * px);
    else ctx.drawImage(sheet, d * 32, 0, 32, 36, gx - 16 * px, gy, 32 * px, 36 * px);
  });
  return true;
}

/**
 * The game's HUD for each player, side by side across a `W`-wide strip whose top is at `y0` (about 56 pixels tall):
 * the stock icons, the damage in the game's digits, the name under them . Plain text where the pictures aren't there.
 */
export function drawMeleeHud(ctx: CanvasRenderingContext2D, players: HudPlayer[], W: number, y0: number) {
  const slot = W / Math.max(1, players.length);
  const stocks = hudImage("stocks.png");
  players.forEach((p, i) => {
    const cx = slot * i + slot / 2;
    const k = Math.min(1, slot / 150); // smaller when four share a phone screen
    // The stock icons, in a row over the damage.
    const n = Math.min(p.stocks, 8);
    const icon = 14 * k;
    for (let s = 0; s < n; s++) {
      const x = cx - (n * (icon + 1)) / 2 + s * (icon + 1);
      if (stocks) {
        const [col, row] = stockCell(p.external, p.kind, p.costume);
        ctx.drawImage(stocks, col * 24, row * 24, 24, 24, x, y0, icon, icon);
      } else {
        ctx.fillStyle = p.ink;
        ctx.beginPath();
        ctx.arc(x + icon / 2, y0 + icon / 2, icon / 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // The damage, in the game's digits and places, shaking when hit (round 1056); flying off when KO'd.
    const text = p.present ? `${Math.floor(p.percent)}%` : "";
    const top = y0 + icon + 1;
    // KO'd and not back yet (in the game the number blows away as they die): only the flying digits.
    const flying = !!p.ko && p.ko.age < 90 && (!p.present || !!p.out);
    if (flying) drawDamage(ctx, p, p.ko!.percent, cx, top, 30 * k);
    if (text && !flying && drawDamage(ctx, { ...p, ko: null }, p.percent, cx, top, 30 * k)) {
      // drawn
    } else if (text && !flying) {
      ctx.textAlign = "center";
      ctx.font = `900 italic ${Math.round(19 * k)}px system-ui, sans-serif`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#000";
      ctx.strokeText(text, cx, top + 18 * k);
      ctx.fillStyle = `rgb(${damageColour(p.percent).join(",")})`;
      ctx.fillText(text, cx, top + 18 * k);
    }
    // The name: white with a dark edge, in the port's colour underneath, as the game shows a name tag.
    const name = p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name;
    ctx.textAlign = "center";
    ctx.font = `800 ${Math.round(10 * Math.max(0.8, k))}px system-ui, sans-serif`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.strokeText(name, cx, top + 30 * k + 9);
    ctx.fillStyle = p.ink;
    ctx.fillText(name, cx, top + 30 * k + 9);
  });
}

/**
 * The game's clock at a frame of the replay (0 = the clock starts), counting down from `start` seconds: minutes,
 * seconds and hundredths, as the game shows them (it counts the hundredths 0-99 across each second's 60 frames).
 * Null for a game without a clock.
 */
export function clockParts(start: number | null, frame: number): { m: number; s: number; cs: number } | null {
  if (start === null) return null;
  const left = Math.max(0, Math.round(start * 60) - Math.max(0, frame));
  const secs = Math.floor(left / 60);
  return { m: Math.floor(secs / 60), s: secs % 60, cs: Math.round(((left % 60) * 99) / 59) };
}

/**
 * The clock in the game's own digits (round 1050, IfAll.dat ScInfTim), centred at `cx` with its top at `top`:
 * "7:59" then the hundredths smaller, white with a dark edge. False when the digits haven't loaded (draw text instead).
 */
export function drawMeleeClock(ctx: CanvasRenderingContext2D, start: number | null, frame: number, cx: number, top: number, size = 20): boolean {
  const c = clockParts(start, frame);
  const img = hudImage("timer.png");
  if (!c || !img) return !c;
  const big = size;
  const small = size * 0.7;
  const step = big * 0.78; // the digits sit a little closer than their 24-pixel cells
  const digits = [...String(c.m)].map(Number);
  const secs = [Math.floor(c.s / 10), c.s % 10];
  const cs = [Math.floor(c.cs / 10), c.cs % 10];
  const width = (digits.length + 2) * step + step * 0.45 + 2 * small * 0.78 + small * 0.35;
  let x = cx - width / 2;
  const digit = (n: number, h: number) => {
    ctx.drawImage(img, n * 24, 0, 24, 24, x, top + (big - h), h, h);
    x += h * 0.78;
  };
  const dot = (y: number, r: number) => {
    ctx.fillStyle = "#0b0b14";
    ctx.beginPath();
    ctx.arc(x + r * 1.2, y, r + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x + r * 1.2, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  digits.forEach((n) => digit(n, big));
  // The colon, then the seconds, a point, and the hundredths smaller.
  dot(top + big * 0.38, big * 0.08);
  dot(top + big * 0.72, big * 0.08);
  x += step * 0.45;
  secs.forEach((n) => digit(n, big));
  dot(top + big * 0.86, big * 0.07);
  x += small * 0.35;
  cs.forEach((n) => digit(n, small));
  return true;
}
