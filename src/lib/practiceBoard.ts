// The practice board (Matthew 2026-12-10: "more like a canvas … basically like a chalkboard"): a free-form board where a
// player draws, writes, and pins notes, goals and stages anywhere. This file is the plain logic: the shapes, cleaning
// what comes from storage, and keeping the board small enough to live inside the practice plan (the account's copy
// is capped at 60,000 characters in the database, so the board gets at most BOARD.chars of it).
// Round 1338 (Matthew: "express themselves through drawings, create flowcharts, and be able to easily share"): any
// colour, a highlighter, stickers, flowchart shapes joined by arrows that follow them, and a board as a link.
import { GAME_KEYS, type GameKey } from "./games";
import { STAGE_SHAPES } from "./stageShapes.data";
import { STOCK_COSTUMES } from "./stockCostumes";
import { STOCK_ICON_KEYS } from "./stockIconKeys";

/** The board's own units: a fixed area the screen zooms over. */
export const BOARD = { w: 2400, h: 1500, items: 60, strokes: 400, strokePoints: 600, text: 280, chars: 32000, minW: 120, maxW: 900, links: 80, shareChars: 6000 } as const;

/** Chalk colours: white, yellow, pink, blue, green, orange, red, purple. Notes use the paper colours of the same index. */
export const CHALK = ["#f3f0e6", "#ffd84d", "#ff8fb1", "#7cc7ff", "#8ee08a", "#ffab5c", "#ff6b6b", "#c9a0ff"] as const;
export const PAPER = ["#f6f3ea", "#fff1a6", "#ffd1df", "#cfe8ff", "#d5f5cf", "#ffdcb8", "#ffc9c9", "#e4d4ff"] as const;
/** A colour: one of the chalks by number, or any colour the player picked ("#rrggbb"). */
export type Ink = number | string;
export const ink = (c: Ink): string => (typeof c === "number" ? CHALK[c] ?? CHALK[0] : c);
export const paper = (c: Ink): string => (typeof c === "number" ? PAPER[c] ?? PAPER[1] : c);
/** Dark or light words, whichever reads on the colour. */
export function inkOn(bg: string): string {
  const n = parseInt(bg.slice(1), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 140 ? "#2a2620" : "#f6f3ea";
}
/** Line widths in board units for thin, medium and thick. */
export const WIDTHS = [0, 4, 8, 16] as const;

/** "hi": a wide see-through stroke, for shading and highlighting. */
export type StrokeKind = "pen" | "hi" | "line" | "arrow" | "box" | "ring";
/** `p`: the points as [x, y, x, y, …] in whole board units. Shapes have two points (start and end). */
export type Stroke = { id: string; k: StrokeKind; c: Ink; w: 1 | 2 | 3; p: number[] };
export type ItemKind = "note" | "text" | "goal" | "stage" | "shape" | "sticker";
export type ShapeKind = "rect" | "round" | "diamond" | "oval";
/** `text`: a note's, chalk text's or shape's words, a stage's key, or a sticker's emoji or character ("game/character", see STICKER_GAMES). `goal`: the pinned goal's id. `s`: a flowchart shape's outline. */
export type BoardItem = { id: string; k: ItemKind; x: number; y: number; w: number; c: Ink; text: string; goal?: string; s?: ShapeKind };
/** An arrow from one pinned thing to another; it follows them when they move. */
export type Link = { id: string; a: string; b: string; c: Ink };
export type Board = { items: BoardItem[]; strokes: Stroke[]; links: Link[] };

export const EMPTY_BOARD: Board = { items: [], strokes: [], links: [] };
export const SHAPES: ShapeKind[] = ["rect", "round", "diamond", "oval"];
/** The games whose character stock icons can be stickers (a sticker's text is then "game/character", like "melee/fox", or "game/character/costume" for costume 2 and up, like "melee/fox/3"). */
export const STICKER_GAMES: GameKey[] = GAME_KEYS.filter((g) => STOCK_ICON_KEYS[g]?.size);
/** A character sticker's picture, or null when the sticker is an emoji. */
export function stickerIcon(text: string): string | null {
  const [game, key, costume, more] = text.split("/");
  if (more !== undefined || !key || !STOCK_ICON_KEYS[game as GameKey]?.has(key)) return null;
  if (costume === undefined) return `/stock/${game}/${key}.webp`;
  const n = /^[1-9]\d?$/.test(costume) ? Number(costume) : 0;
  return n >= 2 && n <= (STOCK_COSTUMES[game as GameKey]?.[key] ?? 1) ? `/stock/${game}/costumes/${key}-${n}.webp` : null;
}
/** A character's stickers, one for each costume, the default first. */
export function stickerCostumes(game: GameKey, key: string): string[] {
  if (!STOCK_ICON_KEYS[game]?.has(key)) return [];
  return Array.from({ length: STOCK_COSTUMES[game]?.[key] ?? 1 }, (_, i) => (i ? `${game}/${key}/${i + 1}` : `${game}/${key}`));
}
export const STICKERS = ["⭐", "🔥", "💡", "❗", "❓", "✅", "❌", "🎯", "👀", "💪", "😀", "😤", "😭", "🥶", "🧠", "⚡", "🛡️", "🗡️", "🕹️", "🏆", "❤️", "💀", "👍", "👎"] as const;
/** A flowchart shape's height from its width (a diamond needs more room for the same words). */
export const shapeHeight = (it: { w: number; s?: ShapeKind }): number => Math.round(it.w * (it.s === "diamond" ? 0.7 : 0.48));

/** The six stages the board can show, by their key in STAGE_SHAPES. */
export const BOARD_STAGES: { key: string; name: string }[] = [
  { key: "battlefield", name: "Battlefield" },
  { key: "fd", name: "Final Destination" },
  { key: "yoshis", name: "Yoshi’s Story" },
  { key: "fountain", name: "Fountain of Dreams" },
  { key: "dreamland", name: "Dream Land" },
  { key: "stadium", name: "Pokémon Stadium" },
];

const KINDS: StrokeKind[] = ["pen", "hi", "line", "arrow", "box", "ring"];
const ITEM_KINDS: ItemKind[] = ["note", "text", "goal", "stage", "shape", "sticker"];
const freehand = (k: StrokeKind): boolean => k === "pen" || k === "hi";

export const boardId = (): string => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`).slice(0, 36);
const id = (v: unknown): string => (typeof v === "string" && /^[A-Za-z0-9-]{4,36}$/.test(v) ? v : boardId());
const int = (v: unknown, min: number, max: number, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const colour = (v: unknown): Ink => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : int(v, 0, CHALK.length - 1, 0));

export function cleanStroke(v: unknown): Stroke | null {
  const o = obj(v);
  const k = KINDS.includes(o.k as StrokeKind) ? (o.k as StrokeKind) : null;
  if (!k) return null;
  const raw = arr(o.p).filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  const pairs = Math.min(Math.floor(raw.length / 2), freehand(k) ? BOARD.strokePoints : 2);
  if (pairs < (freehand(k) ? 1 : 2)) return null;
  const p: number[] = [];
  for (let i = 0; i < pairs; i++) p.push(int(raw[i * 2], 0, BOARD.w, 0), int(raw[i * 2 + 1], 0, BOARD.h, 0));
  return { id: id(o.id), k, c: colour(o.c), w: int(o.w, 1, 3, 2) as 1 | 2 | 3, p };
}

export function cleanItem(v: unknown): BoardItem | null {
  const o = obj(v);
  const k = ITEM_KINDS.includes(o.k as ItemKind) ? (o.k as ItemKind) : null;
  if (!k) return null;
  const text = typeof o.text === "string" ? o.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, BOARD.text) : "";
  if (k === "stage" && !STAGE_SHAPES[text]) return null;
  if (k === "goal" && (typeof o.goal !== "string" || !/^[A-Za-z0-9-]{4,36}$/.test(o.goal))) return null;
  if (k === "sticker" && !stickerIcon(text) && (!text.trim() || [...text].length > 4)) return null;
  const item: BoardItem = { id: id(o.id), k, x: int(o.x, 0, BOARD.w - 40, 40), y: int(o.y, 0, BOARD.h - 40, 40), w: int(o.w, k === "sticker" ? 40 : BOARD.minW, BOARD.maxW, k === "stage" ? 520 : k === "sticker" ? 90 : 220), c: colour(o.c), text };
  if (k === "goal") item.goal = o.goal as string;
  if (k === "shape") item.s = SHAPES.includes(o.s as ShapeKind) ? (o.s as ShapeKind) : "rect";
  return item;
}

/** Whatever was stored, as a board: unknown parts dropped, goal pins only for goals that still exist (when `goalIds` is given). */
export function cleanBoard(v: unknown, goalIds?: Set<string>): Board {
  const o = obj(v);
  const unique = <T extends { id: string }>(xs: T[]): T[] => [...new Map(xs.map((x) => [x.id, x])).values()];
  const items = unique(arr(o.items).map(cleanItem).filter((x): x is BoardItem => x !== null))
    .filter((x) => x.k !== "goal" || !goalIds || goalIds.has(x.goal!))
    .filter((x, i, all) => x.k !== "goal" || all.findIndex((y) => y.k === "goal" && y.goal === x.goal) === i)
    .slice(-BOARD.items);
  const strokes = unique(arr(o.strokes).map(cleanStroke).filter((x): x is Stroke => x !== null)).slice(-BOARD.strokes);
  // An arrow between two things lasts as long as both do; one arrow per pair and direction.
  const there = new Set(items.map((x) => x.id));
  const links = unique(
    arr(o.links)
      .map((v): Link | null => {
        const l = obj(v);
        return typeof l.a === "string" && typeof l.b === "string" && l.a !== l.b && there.has(l.a) && there.has(l.b) ? { id: id(l.id), a: l.a, b: l.b, c: colour(l.c) } : null;
      })
      .filter((x): x is Link => x !== null),
  )
    .filter((x, i, all) => all.findIndex((y) => y.a === x.a && y.b === x.b) === i)
    .slice(-BOARD.links);
  return fitBoard({ items, strokes, links });
}

/** A change to a list (`from` became `to`) made again on a newer copy: only what was added, changed or removed, so what another device did stays. */
export function changeList<T extends { id: string }>(from: T[], to: T[], now: T[]): T[] {
  const [was, next] = [new Map(from.map((x) => [x.id, x])), new Map(to.map((x) => [x.id, x]))];
  const here = new Set(now.map((x) => x.id));
  const out = now
    .filter((x) => next.has(x.id) || !was.has(x.id))
    .map((x) => {
      const n = next.get(x.id);
      return n && JSON.stringify(n) !== JSON.stringify(was.get(x.id)) ? n : x;
    });
  out.push(...to.filter((x) => !was.has(x.id) && !here.has(x.id)));
  // The order (what lies on top) comes along when both sides hold the same things.
  if (out.length !== to.length || !out.every((x) => next.has(x.id))) return out;
  const mine = new Map(out.map((x) => [x.id, x]));
  return to.map((x) => mine.get(x.id)!);
}
/** The same for a whole board. */
export const changeBoard = (from: Board, to: Board, now: Board): Board => ({
  items: changeList(from.items, to.items, now.items),
  strokes: changeList(from.strokes, to.strokes, now.strokes),
  links: changeList(from.links, to.links, now.links),
});

/** How much of the plan the board takes, in characters. */
export const boardSize = (b: Board): number => JSON.stringify(b).length;

/** Drops the oldest drawing until the board fits its space (notes and pins are kept). */
export function fitBoard(b: Board): Board {
  const strokes = b.strokes;
  let size = boardSize({ items: b.items, strokes, links: b.links });
  let cut = 0;
  while (size > BOARD.chars && cut < strokes.length) {
    size -= JSON.stringify(strokes[cut]).length + 1;
    cut++;
  }
  return cut ? { items: b.items, strokes: strokes.slice(cut), links: b.links } : b;
}

/** True when adding `extra` characters would go past the board's space. */
export const boardFull = (b: Board, extra = 0): boolean => boardSize(b) + extra > BOARD.chars;

/** Fewer points for a hand-drawn line that looks the same (Ramer–Douglas–Peucker, within `tolerance` board units). */
export function simplify(points: number[], tolerance = 1.5): number[] {
  const n = points.length / 2;
  if (n <= 2) return points.map(Math.round);
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay, bx, by] = [points[a * 2], points[a * 2 + 1], points[b * 2], points[b * 2 + 1]];
    const len = Math.hypot(bx - ax, by - ay);
    let far = -1;
    let best = tolerance;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = [points[i * 2], points[i * 2 + 1]];
      const d = len ? Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len : Math.hypot(px - ax, py - ay);
      if (d > best) {
        best = d;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(Math.round(points[i * 2]), Math.round(points[i * 2 + 1]));
  return out;
}

/** An SVG path for a stroke: hand-drawn lines smoothed through their points' midpoints. */
export function strokePath(s: Stroke): string {
  const p = s.p;
  if (freehand(s.k)) {
    if (p.length <= 2) return `M${p[0]} ${p[1]}l0.01 0`;
    if (p.length === 4) return `M${p[0]} ${p[1]}L${p[2]} ${p[3]}`;
    let d = `M${p[0]} ${p[1]}`;
    for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
    return `${d}L${p[p.length - 2]} ${p[p.length - 1]}`;
  }
  const [x1, y1, x2, y2] = p;
  if (s.k === "line") return `M${x1} ${y1}L${x2} ${y2}`;
  if (s.k === "box") return `M${x1} ${y1}H${x2}V${y2}H${x1}Z`;
  if (s.k === "ring") {
    const [cx, cy, rx, ry] = [(x1 + x2) / 2, (y1 + y2) / 2, Math.max(1, Math.abs(x2 - x1) / 2), Math.max(1, Math.abs(y2 - y1) / 2)];
    return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0`;
  }
  // An arrow: the line and a head at the end, sized to the line's width.
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const head = 14 + WIDTHS[s.w] * 2;
  const r = (a: number) => `${(x2 - head * Math.cos(ang + a)).toFixed(1)} ${(y2 - head * Math.sin(ang + a)).toFixed(1)}`;
  return `M${x1} ${y1}L${x2} ${y2}M${r(0.5)}L${x2} ${y2}L${r(-0.5)}`;
}

/** True when the point (x, y) is within `r` board units of the stroke's line. */
export function strokeNear(s: Stroke, x: number, y: number, r: number): boolean {
  const near = (ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax;
    const dy = by - ay;
    const t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0;
    return Math.hypot(ax + t * dx - x, ay + t * dy - y) <= r + WIDTHS[s.w] / 2;
  };
  const p = s.p;
  if (freehand(s.k) || s.k === "line" || s.k === "arrow") {
    if (p.length === 2) return near(p[0], p[1], p[0], p[1]);
    for (let i = 0; i < p.length - 2; i += 2) if (near(p[i], p[i + 1], p[i + 2], p[i + 3])) return true;
    return false;
  }
  const [x1, y1, x2, y2] = p;
  if (s.k === "box") return near(x1, y1, x2, y1) || near(x2, y1, x2, y2) || near(x2, y2, x1, y2) || near(x1, y2, x1, y1);
  // A ring: close to the ellipse's edge.
  const [cx, cy, rx, ry] = [(x1 + x2) / 2, (y1 + y2) / 2, Math.max(1, Math.abs(x2 - x1) / 2), Math.max(1, Math.abs(y2 - y1) / 2)];
  const k = Math.hypot((x - cx) / rx, (y - cy) / ry);
  return Math.abs(k - 1) * Math.min(rx, ry) <= r + WIDTHS[s.w] / 2;
}

/** A stage's outline as SVG, in a box `w` board units wide (height from the stage's own shape). */
export function stagePicture(key: string, w: number): { h: number; body: string; platforms: string[]; ledges: [number, number][] } | null {
  const shape = STAGE_SHAPES[key];
  if (!shape) return null;
  const pts = [...shape.body, ...shape.platforms.flat()];
  // The body can reach far down (Yoshi's Story, Fountain): show only the part near the stage, to 60 units down.
  const xs = pts.map(([x]) => x);
  const ys = pts.map(([, y]) => y).map((y) => Math.max(y, -60));
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys) + 8];
  const scale = w / (maxX - minX + 16);
  const sx = (x: number) => +((x - minX + 8) * scale).toFixed(1);
  const sy = (y: number) => +((maxY - Math.max(y, -60)) * scale).toFixed(1);
  const body = shape.body.map(([x, y], i) => `${i ? "L" : "M"}${sx(x)} ${sy(y)}`).join("") + "Z";
  return {
    h: Math.round((maxY - minY + 8) * scale),
    body,
    platforms: shape.platforms.map((pl) => pl.map(([x, y], i) => `${i ? "L" : "M"}${sx(x)} ${sy(y)}`).join("")),
    ledges: shape.ledges.map(([x, y]) => [sx(x), sy(y)]),
  };
}

export type Rect = { x: number; y: number; w: number; h: number; s?: ShapeKind };
/** Where the line from a box's middle towards (tx, ty) leaves the box (its own outline for ovals and diamonds). */
export function edgePoint(r: Rect, tx: number, ty: number, gap = 6): [number, number] {
  const [cx, cy, hw, hh] = [r.x + r.w / 2, r.y + r.h / 2, r.w / 2 + gap, r.h / 2 + gap];
  const [dx, dy] = [tx - cx, ty - cy];
  if (!dx && !dy) return [cx, cy];
  const k = r.s === "oval" ? 1 / Math.hypot(dx / hw, dy / hh) : r.s === "diamond" ? 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh) : Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  return [Math.round(cx + dx * k), Math.round(cy + dy * k)];
}
/** The arrow between two boxes, edge to edge: [x1, y1, x2, y2], or null when they overlap too much to draw one. */
export function linkLine(a: Rect, b: Rect): [number, number, number, number] | null {
  const [ax, ay, bx, by] = [a.x + a.w / 2, a.y + a.h / 2, b.x + b.w / 2, b.y + b.h / 2];
  const [x1, y1] = edgePoint(a, bx, by);
  const [x2, y2] = edgePoint(b, ax, ay);
  // Still pointing the same way after trimming to the edges? Otherwise the boxes overlap.
  return (x2 - x1) * (bx - ax) + (y2 - y1) * (by - ay) > 100 ? [x1, y1, x2, y2] : null;
}
/** The link as a stroke (an arrow), for drawing and for the eraser. */
export const linkStroke = (l: Link, line: [number, number, number, number]): Stroke => ({ id: l.id, k: "arrow", c: l.c, w: 1, p: line });

/** A board for someone else: pinned goals become notes with the goal's words (goals are the player's own). */
export function shareable(b: Board, goals: { id: string; text: string; cue: string }[]): Board {
  return {
    ...b,
    items: b.items.map((it) => {
      if (it.k !== "goal") return it;
      const g = goals.find((x) => x.id === it.goal);
      return { id: it.id, k: "note" as const, x: it.x, y: it.y, w: it.w, c: 1, text: g ? (g.cue ? g.text + "\n▸ " + g.cue : g.text).slice(0, BOARD.text) : "" };
    }).filter((it) => it.k !== "note" || it.text.trim()),
  };
}

const b64url = (bytes: Uint8Array): string => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64url = (code: string): Uint8Array => {
  const s = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
async function pipe(bytes: Uint8Array, through: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(through);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
/** The board packed small enough to ride in a link (/practice#b=…); null where the browser can't pack. */
export async function encodeBoard(b: Board): Promise<string | null> {
  if (typeof CompressionStream === "undefined") return null;
  // Short ids: the link only needs them to tell things apart.
  const ids = new Map<string, string>();
  const short = (v: string) => ids.get(v) ?? (ids.set(v, "i" + ids.size.toString(36).padStart(3, "0")), ids.get(v)!);
  // Hand-drawn lines go a little coarser and as steps from point to point, which packs far smaller.
  const steps = (s: Stroke) => {
    const p = freehand(s.k) ? simplify(s.p, 2.5) : s.p;
    return p.map((v, i) => (i < 2 ? v : v - p[i - 2]));
  };
  const lean = { d: 1, items: b.items.map((x) => ({ ...x, id: short(x.id) })), strokes: b.strokes.map((x) => ({ ...x, id: short(x.id), p: steps(x) })), links: b.links.map((x) => ({ ...x, id: short(x.id), a: short(x.a), b: short(x.b) })) };
  return b64url(await pipe(new TextEncoder().encode(JSON.stringify(lean)), new CompressionStream("deflate-raw")));
}
/** A board from a link, cleaned like any stored board; null if the code isn't one. */
export async function decodeBoard(code: string): Promise<Board | null> {
  if (typeof DecompressionStream === "undefined" || !/^[A-Za-z0-9_-]{8,40000}$/.test(code)) return null;
  try {
    const raw = obj(JSON.parse(new TextDecoder().decode(await pipe(unb64url(code), new DecompressionStream("deflate-raw")))));
    if (raw.d === 1)
      raw.strokes = arr(raw.strokes).map((v) => {
        const s = obj(v);
        const p = arr(s.p).map(Number);
        for (let i = 2; i < p.length; i++) p[i] += p[i - 2];
        return { ...s, p };
      });
    const board = cleanBoard(raw);
    // Goal pins mean nothing on someone else's board.
    const items = board.items.filter((x) => x.k !== "goal");
    return items.length || board.strokes.length ? { ...board, items } : null;
  } catch {
    return null;
  }
}

/** The same board with new ids, for putting someone else's board (or a copy) onto yours. */
export function freshIds(b: Board): Board {
  const ids = new Map<string, string>();
  const fresh = (v: string) => ids.get(v) ?? (ids.set(v, boardId()), ids.get(v)!);
  return { items: b.items.map((x) => ({ ...x, id: fresh(x.id) })), strokes: b.strokes.map((x) => ({ ...x, id: fresh(x.id) })), links: b.links.map((x) => ({ ...x, id: fresh(x.id), a: fresh(x.a), b: fresh(x.b) })) };
}

// ---- The skill map (round 1355): the game's skill areas as one picture, so "this game has so many layers" becomes
// a map with one spot marked. The areas are the Melee lesson topics; the player colors each shape themselves. ----

/** The chalks the map's legend uses: yellow for now, blue for later, green for comfortable. */
export const MAP_CHALK = { now: 1, later: 3, ok: 4 } as const;

/**
 * Adds a skill map around a point: a middle shape joined to one shape per area, and a three-line legend. Null when
 * the board hasn't room for it (pinned things, arrows or stored size).
 */
export function skillMap(b: Board, words: { middle: string; areas: (string | { text: string; c: number })[]; legend: [string, string, string]; icon?: string; compact?: boolean }, at: [number, number]): Board | null {
  const areas = words.areas.slice(0, 10).map((a) => (typeof a === "string" ? { text: a, c: 0 } : a));
  const icon = words.icon && stickerIcon(words.icon) ? words.icon : "";
  if (b.items.length + areas.length + 4 + (icon ? 1 : 0) > BOARD.items || b.links.length + areas.length > BOARD.links) return null;
  // Compact: flatter, with the legend clear above the top shape, so four fit on the board (two rows of two).
  const [rx, ry, w, mid] = [470, words.compact ? 230 : 290, words.compact ? 220 : 250, 190];
  const up = words.compact ? 210 : 140;
  const cx = Math.round(Math.max(rx + w / 2 + 10, Math.min(BOARD.w - rx - w / 2 - 10, at[0])));
  const cy = Math.round(Math.max(ry + up, Math.min(BOARD.h - ry - 80, at[1])));
  const middle: BoardItem = { id: boardId(), k: "shape", s: "oval", w: mid, c: 0, text: words.middle.slice(0, BOARD.text), x: cx - mid / 2, y: cy - Math.round(shapeHeight({ w: mid, s: "oval" }) / 2) };
  const h = shapeHeight({ w, s: "round" });
  const shapes: BoardItem[] = areas.map(({ text, c }, i) => {
    const a = (i / areas.length) * Math.PI * 2 - Math.PI / 2;
    return { id: boardId(), k: "shape", s: "round", w, c, text: text.slice(0, BOARD.text), x: Math.round(cx + Math.cos(a) * rx - w / 2), y: Math.round(cy + Math.sin(a) * ry - h / 2) };
  });
  const legend: BoardItem[] = ([MAP_CHALK.now, MAP_CHALK.later, MAP_CHALK.ok] as number[]).map((c, i) => ({ id: boardId(), k: "text", w: 450, c, text: words.legend[i].slice(0, BOARD.text), x: Math.max(0, cx - rx - w / 2), y: Math.max(0, cy - ry - up) + i * 50 }));
  // A character's icon sits beside the legend, clear of the shapes.
  if (icon) legend.push({ id: boardId(), k: "sticker", w: 70, c: 0, text: icon, x: legend[0].x + 300, y: legend[0].y + (words.compact ? 0 : 145) });
  const next: Board = { ...b, items: [...b.items, middle, ...shapes, ...legend], links: [...b.links, ...shapes.map((s) => ({ id: boardId(), a: middle.id, b: s.id, c: 0 }))] };
  return boardFull(next) ? null : next;
}

// ---- Packing anything small into a link (the board above, and a shared week: lib/practiceWeek.ts) ----

/** A value as the short text after "#x=" in a link, or null where the browser can't pack. */
export async function packJson(value: unknown): Promise<string | null> {
  if (typeof CompressionStream === "undefined") return null;
  return b64url(await pipe(new TextEncoder().encode(JSON.stringify(value)), new CompressionStream("deflate-raw")));
}
/** What `packJson` packed, or null for a broken or cut-short link. Whatever comes back still has to be cleaned. */
export async function unpackJson(code: string): Promise<unknown> {
  if (typeof DecompressionStream === "undefined" || !/^[A-Za-z0-9_-]{8,40000}$/.test(code)) return null;
  try {
    return JSON.parse(new TextDecoder().decode(await pipe(unb64url(code), new DecompressionStream("deflate-raw"))));
  } catch {
    return null;
  }
}
