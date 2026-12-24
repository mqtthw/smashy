"use client";

// New Year (docs/seasonal-themes-plan.md): a few slips of paper turning as they fall behind the page, like the snow
// (components/Snow.tsx), and one burst out of the logo's party hat the first time someone opens Smashy in the new year.
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { backdropSpeed, between, runBackdrop } from "@/lib/backdrop";
import { burstDue, quietPage } from "@/lib/season";

/** Paper colors, front and back: the back is in shade. */
const PAPER = [
  ["#ffd43f", "#b07d14"],
  ["#4d8dff", "#2450a8"],
  ["#f4eedf", "#a7a18f"],
  ["#ff5a43", "#a32a1b"],
  ["#36c3b6", "#167a73"],
] as const;
type Slip = {
  x: number; y: number; w: number; h: number;
  vx: number; vy: number;
  /** Turning over (flip) and round (spin), each at its own speed. */
  flip: number; flipBy: number; spin: number; spinBy: number;
  sway: number; phase: number; alpha: number; paper: (typeof PAPER)[number];
};

const slip = (size: number): Slip => ({
  x: 0, y: 0, vx: 0, vy: 0,
  w: between([5, 7.5]) * size, h: between([9, 13]) * size,
  flip: Math.random() * 6.3, flipBy: between([1.4, 3.2]) * (Math.random() < 0.5 ? -1 : 1),
  spin: Math.random() * 6.3, spinBy: between([-0.8, 0.8]),
  sway: between([10, 24]), phase: Math.random() * 6.3, alpha: 1,
  paper: PAPER[Math.floor(Math.random() * PAPER.length)],
});

/** One slip, slightly curled: which side shows, and how much of it, comes from how far it has turned over. */
function drawSlip(g: CanvasRenderingContext2D, s: Slip, x: number) {
  const turned = Math.cos(s.flip);
  const h = Math.max(0.8, Math.abs(turned) * s.h) / 2;
  const w = s.w / 2;
  const curl = Math.sin(s.flip) * s.h * 0.22;
  g.save();
  g.translate(x, s.y);
  g.rotate(s.spin);
  g.beginPath();
  g.moveTo(-w, -h);
  g.quadraticCurveTo(0, -h + curl, w, -h);
  g.lineTo(w, h);
  g.quadraticCurveTo(0, h + curl, -w, h);
  g.closePath();
  g.globalAlpha = s.alpha;
  g.fillStyle = s.paper[turned > 0 ? 0 : 1];
  g.fill();
  // Paper catches the light when it faces up, and darkens as it turns away.
  g.globalAlpha = s.alpha * (turned > 0.8 ? (turned - 0.8) * 1.6 : (1 - Math.abs(turned)) * 0.35);
  g.fillStyle = turned > 0.8 ? "#fff" : "#080a1c";
  g.fill();
  g.restore();
}

function drift(canvas: HTMLCanvasElement) {
  let slips: Slip[] = [];
  let clock = Math.random() * 100;
  return runBackdrop(canvas, "newyear", {
    fill(w, h) {
      const small = h < 120; // the phone's strip
      slips = Array.from({ length: small ? 7 : Math.round(Math.min(34, (w * h) / 42_000)) }, () => {
        const near = Math.random(); // farther ones are smaller, slower and fainter
        return { ...slip(small ? 0.55 : 0.65 + near * 0.6), x: Math.random() * w, y: Math.random() * (h + 40) - 20, vy: (small ? 9 : 17) + near * 17, sway: small ? 5 : 10 + near * 16, alpha: 0.5 + near * 0.42 };
      });
    },
    draw(g, w, h, seconds) {
      clock += seconds;
      const breeze = Math.sin(clock * 0.17) * 5;
      for (const s of slips) {
        s.flip += s.flipBy * seconds;
        s.spin += s.spinBy * seconds;
        // A slip falls faster edge-on than flat.
        s.y += s.vy * (0.75 + 0.5 * Math.abs(Math.sin(s.flip))) * seconds;
        s.x += breeze * seconds;
        if (s.y > h + 20) {
          s.y = -20;
          s.x = Math.random() * w;
        }
        if (s.x > w + 20) s.x -= w + 40;
        if (s.x < -20) s.x += w + 40;
        drawSlip(g, s, s.x + Math.sin(clock * 0.8 + s.phase) * s.sway);
      }
    },
  });
}

/** The burst: out of the hat, over the page for four seconds, without getting in the way of a tap. */
function burst(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d");
  const logo = [...document.querySelectorAll<HTMLElement>(".logo")].find((l) => l.offsetWidth > 0 && l.getBoundingClientRect().bottom > 0);
  if (!g || !logo) return () => {};
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const box = logo.getBoundingClientRect();
  const force = Math.min(1.15, Math.max(0.52, w / 1300));
  const slips = Array.from({ length: Math.round(20 + 110 * force) }, () => {
    const angle = between([-0.5, 1.2]); // over the page: the logo is in its top left corner
    const speed = between([300, 2300]) * force;
    return { ...slip(between([0.8, 1.35])), x: box.left + box.height * 0.35, y: box.top - 2, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, flipBy: between([5, 12]) * (Math.random() < 0.5 ? -1 : 1), spinBy: between([-3, 3]) };
  });
  let frame = 0;
  let last = 0;
  let age = 0;
  function tick(time: number) {
    if (!g) return;
    const seconds = last ? Math.min(0.05, (time - last) / 1000) : 0;
    last = time;
    age += seconds;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, w, h);
    if (age > 4) return;
    const drag = Math.exp(-2.5 * seconds);
    for (const s of slips) {
      s.vx *= drag;
      s.vy = s.vy * drag + 330 * seconds;
      s.x += s.vx * seconds;
      s.y += s.vy * seconds;
      const slow = Math.exp(-0.7 * seconds);
      s.flipBy *= slow;
      s.spinBy *= slow;
      s.flip += s.flipBy * seconds;
      s.spin += s.spinBy * seconds;
      s.alpha = Math.min(1, (4 - age) / 1.2);
      drawSlip(g, s, s.x + Math.sin(age * 3 + s.phase) * s.sway * Math.min(1, age) * 0.6);
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

function Drifting() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => (ref.current ? drift(ref.current) : undefined), []);
  return <canvas ref={ref} className="season-drift" />;
}

function Burst() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || backdropSpeed() === 0) return;
    let stop = () => {};
    // After the page has settled; it counts as seen only once it plays.
    const wait = setTimeout(() => {
      if (document.visibilityState === "visible" && burstDue(new Date(), window.location.search)) stop = burst(canvas);
    }, 900);
    return () => {
      clearTimeout(wait);
      stop();
    };
  }, []);
  return createPortal(<canvas ref={ref} className="season-burst" aria-hidden="true" />, document.body);
}

export default function Confetti() {
  if (quietPage(usePathname())) return null;
  return (
    <>
      <Drifting />
      <Burst />
    </>
  );
}
