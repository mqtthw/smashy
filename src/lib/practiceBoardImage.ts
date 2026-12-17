// The practice board as a picture (round 1338, Matthew: "be able to easily share"): drawn on a canvas in the browser,
// cropped to what's on the board, so it can be shared, saved or pasted into a chat. It follows the look of the board
// on screen (components/practice/BoardTab.tsx) closely, not exactly: words are wrapped here by measuring them.
import { pixelArtIcon } from "./mainBadge";
import { ink, inkOn, linkLine, linkStroke, paper, shapeHeight, stagePicture, stickerIcon, strokePath, WIDTHS, type Board, type BoardItem, type Rect } from "./practiceBoard";

type Goal = { id: string; text: string; cue: string; done: boolean };
export type PictureWords = { stage: (key: string) => string; goal: string };

const NOTE = { pad: 16, top: 24, size: 26, line: 36 };
const TEXT = { size: 34, line: 42 };
const SHAPE = { size: 24, line: 30 };

/** Words wrapped to `width`, keeping the player's own line breaks; a word too long for a line is cut. */
export function wrap(measure: (s: string) => number, text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (measure(w) > width && w.length > 1) {
        // Too long by itself: fill the line with as much as fits.
        let n = w.length - 1;
        while (n > 1 && measure((line ? `${line} ` : "") + w.slice(0, n)) > width) n--;
        if (line && measure(`${line} ${w.slice(0, n)}`) > width) {
          out.push(line);
          line = "";
          continue;
        }
        out.push((line ? `${line} ` : "") + w.slice(0, n));
        line = "";
        w = w.slice(n);
      }
      if (!line) line = w;
      else if (measure(`${line} ${w}`) <= width) line += ` ${w}`;
      else {
        out.push(line);
        line = w;
      }
    }
    out.push(line);
  }
  return out;
}

/** Loads the character icons a board's stickers use, ready for `boardPicture`. One that fails to load is left out. */
export async function stickerPictures(board: Board): Promise<Map<string, HTMLImageElement>> {
  const urls = [...new Set(board.items.flatMap((it) => (it.k === "sticker" ? [stickerIcon(it.text) ?? ""] : [])))].filter(Boolean);
  const loaded = await Promise.all(
    urls.map(
      (url) =>
        new Promise<[string, HTMLImageElement] | null>((done) => {
          const img = new Image();
          img.onload = () => done([url, img]);
          img.onerror = () => done(null);
          img.src = url;
        }),
    ),
  );
  return new Map(loaded.filter((x) => x !== null));
}

/** Draws the board and returns the canvas. `icons`: its character stickers' pictures, from `stickerPictures`. */
export function boardPicture(board: Board, goals: Goal[], words: PictureWords, icons?: Map<string, HTMLImageElement>): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const font = (px: number, weight = 400) => `${weight} ${px}px ${family}`;
  const lines = (text: string, px: number, weight: number, width: number) => {
    ctx.font = font(px, weight);
    return wrap((s) => ctx.measureText(s).width, text, width);
  };

  // Each thing's box, as tall as its words need.
  type Laid = { it: BoardItem; r: Rect; rows: string[]; cue: string[] };
  const laid: Laid[] = board.items.map((it) => {
    let h = 60;
    let rows: string[] = [];
    let cue: string[] = [];
    if (it.k === "note") {
      rows = lines(it.text, NOTE.size, 400, it.w - NOTE.pad * 2);
      h = NOTE.top + rows.length * NOTE.line + NOTE.pad;
    } else if (it.k === "text") {
      rows = lines(it.text, TEXT.size, 600, it.w);
      h = rows.length * TEXT.line;
    } else if (it.k === "goal") {
      const g = goals.find((x) => x.id === it.goal);
      rows = lines(g?.text ?? "", 22, 700, it.w - 32);
      cue = g?.cue ? lines(`▸ ${g.cue}`, 18, 400, it.w - 32) : [];
      h = 16 + 24 + rows.length * 30 + cue.length * 25 + 16;
    } else if (it.k === "shape") {
      h = shapeHeight(it);
      rows = lines(it.text, SHAPE.size, 600, it.w * (it.s === "diamond" ? 0.55 : 0.84));
    } else if (it.k === "stage") h = (stagePicture(it.text, it.w)?.h ?? 0) + 30;
    else if (it.k === "sticker") h = stickerIcon(it.text) ? it.w : Math.round(it.w * 1.1);
    return { it, r: { x: it.x, y: it.y, w: it.w, h, s: it.s }, rows, cue };
  });

  // Crop to what's there, with a margin.
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const reach = (x: number, y: number) => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  };
  for (const { r } of laid) {
    reach(r.x, r.y);
    reach(r.x + r.w, r.y + r.h);
  }
  for (const s of board.strokes) for (let i = 0; i < s.p.length; i += 2) reach(s.p[i], s.p[i + 1]);
  if (x0 === Infinity) [x0, y0, x1, y1] = [0, 0, 800, 500];
  const margin = 70;
  const w = Math.max(640, Math.ceil(x1 - x0) + margin * 2);
  const h = Math.max(400, Math.ceil(y1 - y0) + margin * 2);
  const ox = Math.round((w - (x1 - x0)) / 2 - x0);
  const oy = Math.round((h - (y1 - y0)) / 2 - y0);
  canvas.width = w;
  canvas.height = h;

  // The board and its wooden frame.
  ctx.fillStyle = "#22302a";
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w * 0.25, h * 0.3, 0, w * 0.25, h * 0.3, Math.max(w, h) * 0.6);
  glow.addColorStop(0, "rgba(255,255,255,0.06)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#6b4a2e";
  ctx.lineWidth = 16;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.translate(ox, oy);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.textBaseline = "top";
  const pin = (r: Rect) => {
    ctx.fillStyle = "#d6453d";
    ctx.beginPath();
    ctx.arc(r.x + r.w / 2, r.y + 14, 8, 0, Math.PI * 2);
    ctx.fill();
  };
  const paperBox = (r: Rect, fill: string, edge?: string) => {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = fill;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.restore();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = 3;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    }
  };

  const ordered = [...laid.filter((l) => l.it.k === "stage"), ...laid.filter((l) => l.it.k !== "stage")];
  for (const { it, r, rows, cue } of ordered) {
    if (it.k === "stage") {
      const pic = stagePicture(it.text, it.w);
      if (!pic) continue;
      const c = ink(it.c);
      ctx.font = font(16, 600);
      ctx.fillStyle = c;
      ctx.globalAlpha = 0.7;
      ctx.fillText(words.stage(it.text), r.x, r.y);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(r.x, r.y + 26);
      const body = new Path2D(pic.body);
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = c;
      ctx.fill(body);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = c;
      ctx.lineWidth = 3;
      ctx.stroke(body);
      ctx.lineWidth = 5;
      for (const d of pic.platforms) ctx.stroke(new Path2D(d));
      ctx.fillStyle = "#ffd84d";
      for (const [x, y] of pic.ledges) {
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (it.k === "note") {
      const bg = paper(it.c);
      paperBox(r, bg);
      pin(r);
      ctx.font = font(NOTE.size);
      ctx.fillStyle = inkOn(bg);
      rows.forEach((row, i) => ctx.fillText(row, r.x + NOTE.pad, r.y + NOTE.top + i * NOTE.line + 4));
    } else if (it.k === "text") {
      ctx.font = font(TEXT.size, 600);
      ctx.fillStyle = ink(it.c);
      rows.forEach((row, i) => ctx.fillText(row, r.x, r.y + i * TEXT.line + 4));
    } else if (it.k === "goal") {
      const g = goals.find((x) => x.id === it.goal);
      paperBox(r, "#fdfaf0", ink(it.c));
      pin(r);
      ctx.font = font(15, 700);
      ctx.fillStyle = "#8a6d1f";
      ctx.fillText(`🎯 ${words.goal.toUpperCase()}`, r.x + 16, r.y + 16);
      ctx.fillStyle = "#2a2620";
      ctx.globalAlpha = g?.done ? 0.6 : 1;
      ctx.font = font(22, 700);
      rows.forEach((row, i) => ctx.fillText(row, r.x + 16, r.y + 42 + i * 30));
      ctx.font = font(18);
      cue.forEach((row, i) => ctx.fillText(row, r.x + 16, r.y + 44 + rows.length * 30 + i * 25));
      ctx.globalAlpha = 1;
    } else if (it.k === "shape") {
      const c = ink(it.c);
      const path = new Path2D();
      const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
      if (it.s === "oval") path.ellipse(cx, cy, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
      else if (it.s === "diamond") {
        path.moveTo(cx, r.y);
        path.lineTo(r.x + r.w, cy);
        path.lineTo(cx, r.y + r.h);
        path.lineTo(r.x, cy);
        path.closePath();
      } else if (it.s === "round") path.roundRect(r.x, r.y, r.w, r.h, r.h / 2);
      else path.rect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = c;
      ctx.fill(path);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = c;
      ctx.lineWidth = 4;
      ctx.stroke(path);
      ctx.font = font(SHAPE.size, 600);
      ctx.fillStyle = c;
      ctx.textAlign = "center";
      const top = cy - (rows.length * SHAPE.line) / 2;
      rows.forEach((row, i) => ctx.fillText(row, cx, top + i * SHAPE.line + 3));
      ctx.textAlign = "left";
    } else if (it.k === "sticker" && stickerIcon(it.text)) {
      const src = stickerIcon(it.text)!;
      const img = icons?.get(src);
      if (img) {
        ctx.imageSmoothingEnabled = !pixelArtIcon(src, it.w);
        ctx.drawImage(img, r.x, r.y, it.w, it.w);
        ctx.imageSmoothingEnabled = true;
      }
    } else if (it.k === "sticker") {
      ctx.font = font(Math.round(it.w * 0.8));
      ctx.textAlign = "center";
      ctx.fillText(it.text, r.x + r.w / 2, r.y + it.w * 0.12);
      ctx.textAlign = "left";
    }
  }

  // Chalk and arrows go over everything, as on screen.
  const rects = new Map(laid.map((l) => [l.it.id, l.r]));
  const arrows = board.links.flatMap((l) => {
    const [a, b] = [rects.get(l.a), rects.get(l.b)];
    const line = a && b ? linkLine(a, b) : null;
    return line ? [linkStroke(l, line)] : [];
  });
  for (const s of [...board.strokes, ...arrows]) {
    ctx.strokeStyle = ink(s.c);
    ctx.lineWidth = WIDTHS[s.w] * (s.k === "hi" ? 3 : 1);
    ctx.globalAlpha = s.k === "hi" ? 0.35 : 0.92;
    ctx.stroke(new Path2D(strokePath(s)));
  }
  ctx.globalAlpha = 1;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = font(18, 600);
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.fillText("smashy.gg/practice", w - 28, h - 26);
  return canvas;
}

export const canvasBlob = (canvas: HTMLCanvasElement): Promise<Blob | null> => new Promise((done) => canvas.toBlob(done, "image/png"));
