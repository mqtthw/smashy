// Ultimate's stages as the game draws them (round 1540): painted side on from the game's own models and textures by
// tools/ultimate-files/stage.py and paint-stage.mjs into public/outlines/ultimate/stages/<stage>.webp, with
// <stage>.json saying its scale and where the game's origin (the stage's middle, floor height) falls in it. Drawn
// only when this browser has the Graphics switch on Detailed (stageDetail), as the Melee games' stage pictures are;
// where the pictures aren't served (the open-source copy) nothing loads and the plain outline stays.
// "battlefield-close" (round 1674): the middle of Battlefield at twice the sharpness, for the parry trainer's close view.
export type UltStageName = "end" | "battlefield" | "battlefield-close";
export type UltStagePicture = { img: HTMLImageElement; cells: number; left: number; top: number };

const pictures: Partial<Record<UltStageName, UltStagePicture | null>> = {};
const asked = new Set<UltStageName>();

/** The stage's picture once it has loaded (null while loading, and where there's none); the first call starts it. */
export function ultStage(name: UltStageName): UltStagePicture | null {
  if (!asked.has(name)) {
    asked.add(name);
    pictures[name] = null;
    fetch(`/outlines/ultimate/stages/${name}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((meta: { cells: number; left: number; top: number }) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => (pictures[name] = { img, ...meta });
        img.src = `/outlines/ultimate/stages/${name}.webp`;
      })
      .catch(() => {
        // not served here: the plain look stays
      });
  }
  return pictures[name] ?? null;
}

/** Draws it with the game's origin at canvas (x0, y0), at `s` canvas pixels a game unit. */
export function drawUltStage(ctx: CanvasRenderingContext2D, p: UltStagePicture, x0: number, y0: number, s: number): void {
  const k = s / p.cells;
  ctx.drawImage(p.img, x0 + p.left * k, y0 + p.top * k, p.img.width * k, p.img.height * k);
}
