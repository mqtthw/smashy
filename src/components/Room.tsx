"use client";

// The room behind every page: a grid floor that slides toward you and one wireframe solid, turning (look/background.css
// has the floor and the colors). The solid is drawn on a small canvas, 30 times a second, only where there's room for it
// beside the page and only while it moves; phones and small tablets never draw it.
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ROOM_KEY, applyRoom, readRoom, roomSpeed, sectionShape, type Room as RoomChoice, type RoomShape } from "@/lib/room";
import { ROOM_SOLIDS } from "@/lib/roomSolids";
import { SEASON_KEY, applySeason, seasonFor, type Season } from "@/lib/season";
import { useStoredState } from "@/lib/useStoredState";

const SIZE = 680; // canvas units; the stylesheet decides how big it looks
const RADIUS = 232;
const FLIP_MS = 620;
const TILT = 0.34;
const LEAN = [Math.cos(-0.2), Math.sin(-0.2)] as const; // the site's 12 degrees
/** The globe of rings around the solid: how far round each one stands, and how strong it is. */
const RINGS = [[0, 1], [1.05, 0.8], [2.1, 0.8]] as const;

function start(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d");
  if (!g) return () => {};
  const root = document.documentElement;
  const wide = window.matchMedia("(min-width: 72rem)");
  const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const nav = document.querySelector("nav[data-section]");
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = canvas.height = SIZE * ratio;

  let room: RoomChoice = readRoom(null);
  let now: RoomShape = "globe"; // on screen
  let next: RoomShape | null = null; // being flipped to
  let flipAt = 0;
  let last = 0;
  let turn = 0.6;
  let color = "";
  let colorUntil = 0; // the section's color fades: keep reading it until then
  let frame = 0;

  const want = () => (room.shape === "auto" ? sectionShape(nav?.getAttribute("data-section")) : room.shape);
  const speed = () => roomSpeed(room.motion, lessMotion.matches);

  function place(p: readonly number[], size: number, y: number, x: number): [number, number, number] {
    const X = p[0] * Math.cos(y) + p[2] * Math.sin(y);
    const Z = p[2] * Math.cos(y) - p[0] * Math.sin(y);
    const Y = p[1] * Math.cos(x) - Z * Math.sin(x);
    const depth = p[1] * Math.sin(x) + Z * Math.cos(x);
    const near = (3.6 / (3.6 - depth * size)) * size * RADIUS;
    return [SIZE / 2 + (X * LEAN[0] - Y * LEAN[1]) * near, SIZE / 2 + (X * LEAN[1] + Y * LEAN[0]) * near, depth];
  }

  function draw(time: number) {
    if (!g) return;
    const line = (a: number[], b: number[], width: number, alpha: number) => {
      g.globalAlpha = alpha;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.stroke();
    };
    let size = 1;
    let spin = 0;
    if (next) {
      const t = Math.min(1, (time - flipAt) / FLIP_MS);
      if (t >= 0.5) now = next;
      size = Math.max(0.001, Math.abs(Math.cos(Math.PI * t)) ** 0.7);
      spin = t * t * (3 - 2 * t) * Math.PI * 2;
      if (t >= 1) next = null;
    }
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, SIZE, SIZE);
    g.strokeStyle = g.fillStyle = color;
    g.lineCap = "round";
    // Everything is fainter at the back and stronger at the front.
    for (const [round, strength] of RINGS) {
      let from: number[] | null = null;
      for (let i = 0; i <= 40; i++) {
        const u = (i / 40) * Math.PI * 2;
        const to = place([Math.cos(u) * 1.3 * Math.cos(round), Math.sin(u) * 1.3, Math.cos(u) * 1.3 * Math.sin(round)], 1, -turn * 0.45, 0.3);
        if (from) line(from, to, 1.1, (0.13 + (0.2 * (to[2] + 1.3)) / 2.6) * strength);
        from = to;
      }
    }
    const solid = ROOM_SOLIDS[now];
    const at = solid.v.map((p) => place(p, size, turn + spin, TILT));
    g.globalAlpha = 0.035;
    for (const face of solid.p) {
      g.beginPath();
      face.forEach((i, n) => (n ? g.lineTo(at[i][0], at[i][1]) : g.moveTo(at[i][0], at[i][1])));
      g.fill();
    }
    for (const [i, j] of [...solid.e].sort((a, b) => at[a[0]][2] + at[a[1]][2] - at[b[0]][2] - at[b[1]][2])) {
      const front = ((at[i][2] + at[j][2]) / 2 + 1) / 2;
      line(at[i], at[j], 1.3 + 1.7 * front, 0.16 + 0.6 * front);
    }
    for (const p of at) {
      const front = (p[2] + 1) / 2;
      g.globalAlpha = 0.25 + 0.7 * front;
      g.beginPath();
      g.arc(p[0], p[1], 1.6 + 2 * front, 0, Math.PI * 2);
      g.fill();
    }
  }

  function tick(time: number) {
    frame = 0;
    if (!wide.matches || room.view !== "full") return;
    const busy = next !== null || time < colorUntil || speed() > 0;
    if (busy) frame = requestAnimationFrame(tick);
    if (busy && time - last < 32) return;
    turn += Math.min(0.1, (time - last) / 1000) * 0.11 * speed();
    last = time;
    if (time < colorUntil || !color) color = getComputedStyle(canvas).color;
    draw(time);
  }

  /** The section, a choice or the window changed. */
  function wake() {
    room = readRoom([["data-room", "auto"], ["data-room-shape", "auto"], ["data-room-motion", "auto"], ["data-room-view", "full"]].map(([a, usual]) => root.getAttribute(a) ?? usual).join(" "));
    const time = performance.now();
    if (want() !== (next ?? now)) {
      if (speed() > 0 && color) {
        next = want();
        flipAt = time;
      } else {
        now = want();
        next = null;
      }
    }
    colorUntil = time + 1000;
    if (!frame) frame = requestAnimationFrame(tick);
  }

  now = want();
  wake();
  const watch = new MutationObserver(wake);
  watch.observe(root, { attributes: true, attributeFilter: ["data-room", "data-room-shape", "data-room-motion", "data-room-view"] });
  if (nav) watch.observe(nav, { attributes: true, attributeFilter: ["data-section"] });
  wide.addEventListener("change", wake);
  lessMotion.addEventListener("change", wake);
  // Changed on Profile in another tab.
  const other = (e: StorageEvent) => e.key === ROOM_KEY && applyRoom(readRoom(e.newValue), root);
  window.addEventListener("storage", other);
  return () => {
    cancelAnimationFrame(frame);
    watch.disconnect();
    wide.removeEventListener("change", wake);
    lessMotion.removeEventListener("change", wake);
    window.removeEventListener("storage", other);
  };
}

/** Loaded only while it's the season (lib/season.ts). */
const TOUCHES = {
  christmas: dynamic(() => import("./Snow"), { ssr: false }),
  newyear: dynamic(() => import("./Confetti"), { ssr: false }),
} satisfies Record<Season, unknown>;

export default function Room() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [season, setSeason] = useState<Season | null>(null);
  const [holidays] = useStoredState(SEASON_KEY, "");
  useEffect(() => (ref.current ? start(ref.current) : undefined), []);
  useEffect(() => {
    // Holiday touches can be switched off on Profile, here or in another tab.
    const now = seasonFor(window.location.search, holidays, new Date());
    applySeason(now, document.documentElement);
    const frame = requestAnimationFrame(() => setSeason(now));
    return () => cancelAnimationFrame(frame);
  }, [holidays]);
  const Touch = season && TOUCHES[season];
  return (
    <div className="room" aria-hidden="true">
      <div className="room-floor" />
      <canvas ref={ref} />
      {Touch && <Touch />}
    </div>
  );
}
