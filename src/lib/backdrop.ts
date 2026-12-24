// What the holiday backgrounds share (components/Snow.tsx, components/Confetti.tsx): a canvas in the room that draws 30
// times a second at the background's Motion choice, stops when there's nothing to move, and follows its own size.
import { roomSpeed, type Room } from "@/lib/room";
import type { Season } from "@/lib/season";

export type Backdrop = {
  /** Make the pieces for this size, in CSS pixels. */
  fill: (w: number, h: number) => void;
  /** Move them on by this many seconds and draw them. */
  draw: (g: CanvasRenderingContext2D, w: number, h: number, seconds: number) => void;
};

/** How fast the background moves now; 0 when it doesn't. */
export function backdropSpeed(root = document.documentElement): number {
  if (root.dataset.roomView === "plain") return 0;
  return roomSpeed((root.dataset.roomMotion ?? "auto") as Room["motion"], window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

export function runBackdrop(canvas: HTMLCanvasElement, season: Season, { fill, draw }: Backdrop) {
  const g = canvas.getContext("2d");
  if (!g) return () => {};
  const root = document.documentElement;
  const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ratio = Math.min(1.5, window.devicePixelRatio || 1);
  let w = 0;
  let h = 0;
  let last = 0;
  let frame = 0;

  function tick(time: number) {
    frame = 0;
    const pace = backdropSpeed(root);
    if (!g || pace === 0 || root.dataset.season !== season) {
      g?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    frame = requestAnimationFrame(tick);
    if (time - last < 32) return;
    const seconds = Math.min(0.1, (time - last) / 1000) * pace;
    last = time;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    draw(g, w, h, seconds);
  }
  const wake = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  const sizes = new ResizeObserver(() => {
    if (Math.abs(canvas.clientWidth - w) > 1 || Math.abs(canvas.clientHeight - h) > 80) {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      fill(w, h);
    }
    wake();
  });
  sizes.observe(canvas);
  const marks = new MutationObserver(wake);
  marks.observe(root, { attributes: true, attributeFilter: ["data-season", "data-room-motion", "data-room-view"] });
  lessMotion.addEventListener("change", wake);
  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    marks.disconnect();
    lessMotion.removeEventListener("change", wake);
  };
}

export const between = ([a, b]: readonly [number, number]) => a + Math.random() * (b - a);
