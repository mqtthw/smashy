// Loading and drawing one move's moving picture (round 1689): the files tools/melee-disc/build-frame-pictures.mjs makes.
import { decodeImage, drawPart, type Decoded } from "@/lib/decodedImage";
import { frameShapes, type Look, type PictureFile } from "@/lib/frameShapes";

export type MovePicture = PictureFile & { images: Decoded[] };

export async function loadPicture(src: string): Promise<MovePicture | null> {
  try {
    const r = await fetch(src);
    if (!r.ok) return null;
    const file = (await r.json()) as PictureFile;
    const base = src.slice(0, src.lastIndexOf("/") + 1);
    const images = await Promise.all(file.sheets.map((s) => decodeImage(base + s)));
    return images.every((i): i is Decoded => !!i) ? { ...file, images } : null;
  } catch {
    return null;
  }
}

/** One frame (1 is the first), filling a picture `w` by `h`. */
export function drawMove(ctx: CanvasRenderingContext2D, p: MovePicture, frame: number, w: number, h: number, look: Look) {
  const { sprite: s, floor, capsules } = frameShapes(p, frame, w, h, look);
  ctx.clearRect(0, 0, w, h);
  if (look.back) {
    ctx.fillStyle = look.back;
    ctx.fillRect(0, 0, w, h);
  }
  if (floor !== null) {
    ctx.fillStyle = "rgba(190,200,255,0.35)";
    ctx.fillRect(0, floor, w, 2);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (s) drawPart(ctx, p.images[s.sheet], s.x, s.y, s.w, s.h, s.left, s.top, s.w * s.scale, s.h * s.scale);
  for (const { ax, ay, bx, by, r, color, fill, line } of capsules) {
    ctx.beginPath();
    if (Math.hypot(bx - ax, by - ay) < 0.5) ctx.arc(ax, ay, r, 0, Math.PI * 2);
    else {
      const a = Math.atan2(by - ay, bx - ax);
      ctx.arc(bx, by, r, a - Math.PI / 2, a + Math.PI / 2);
      ctx.arc(ax, ay, r, a + Math.PI / 2, a + (Math.PI * 3) / 2);
      ctx.closePath();
    }
    ctx.globalAlpha = fill;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = line;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
}
