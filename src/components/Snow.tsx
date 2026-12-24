"use client";

// Christmas snow behind the page (docs/seasonal-themes-plan.md): three depths of flakes, each falling and swaying at its
// own pace, with a slow breeze through all of them. It sits in the room (components/Room.tsx), so never over text, and
// follows the background's Motion choice; with motion off, or on a device that asks for less, there's none. None on the pages people play or run brackets on, either (quietPage).
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { between, runBackdrop } from "@/lib/backdrop";
import { quietPage } from "@/lib/season";

/** Per depth: flakes per 100,000 square pixels, size, fall in pixels a second, sway, strength, and how soft. */
const DEPTHS = [
  { many: 5.2, size: [1.1, 1.8], fall: [13, 20], sway: 7, alpha: 0.62, soft: 0.35 },
  { many: 2.4, size: [2, 3.2], fall: [24, 34], sway: 14, alpha: 0.88, soft: 0.45 },
  { many: 0.55, size: [4, 7], fall: [42, 58], sway: 24, alpha: 0.6, soft: 0.1 },
] as const;
type Flake = { x: number; y: number; r: number; fall: number; sway: number; beat: number; phase: number; alpha: number; sprite: HTMLCanvasElement };

/** One soft round flake: solid up to `soft` of its radius, then fading. */
function drawSprite(soft: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d");
  if (!g) return c;
  const fade = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  fade.addColorStop(0, "rgb(245 248 255)");
  fade.addColorStop(soft, "rgb(238 243 255 / 0.95)");
  fade.addColorStop(0.7, "rgb(214 224 255 / 0.35)");
  fade.addColorStop(1, "rgb(200 214 255 / 0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, 32, 32);
  return c;
}

function start(canvas: HTMLCanvasElement) {
  const sprites = DEPTHS.map((d) => drawSprite(d.soft));
  let flakes: Flake[] = [];
  let clock = Math.random() * 100;
  return runBackdrop(canvas, "christmas", {
    fill(w, h) {
      const area = (w * h) / 100_000;
      const small = h < 120; // the phone's strip: a few more for its size, none of the big soft ones
      flakes = DEPTHS.flatMap((d, i) =>
        small && i === 2 ? [] : Array.from({ length: Math.round(d.many * area * (small ? 9 : 1)) }, () => ({
          x: Math.random() * w,
          y: Math.random() * (h + 20) - 10,
          r: between(d.size) * (small ? 0.85 : 1),
          fall: between(d.fall) * (small ? 0.6 : 1),
          sway: d.sway * (0.5 + Math.random()) * (small ? 0.5 : 1),
          beat: 0.25 + Math.random() * 0.5,
          phase: Math.random() * 6.3,
          alpha: d.alpha * (0.65 + Math.random() * 0.35),
          sprite: sprites[i],
        })),
      );
    },
    draw(g, w, h, seconds) {
      clock += seconds;
      const breeze = Math.sin(clock * 0.13) * 0.32 + Math.sin(clock * 0.31 + 1) * 0.14;
      for (const f of flakes) {
        f.y += f.fall * seconds;
        f.x += f.fall * breeze * seconds;
        if (f.y > h + 10) {
          f.y = -10;
          f.x = Math.random() * w;
        }
        if (f.x > w + 20) f.x -= w + 40;
        if (f.x < -20) f.x += w + 40;
        g.globalAlpha = f.alpha;
        const size = f.r * 2.6;
        g.drawImage(f.sprite, f.x + Math.sin(clock * f.beat + f.phase) * f.sway - size / 2, f.y - size / 2, size, size);
      }
    },
  });
}

function Flakes() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => (ref.current ? start(ref.current) : undefined), []);
  return <canvas ref={ref} className="season-drift" />;
}

export default function Snow() {
  return quietPage(usePathname()) ? null : <Flakes />;
}
