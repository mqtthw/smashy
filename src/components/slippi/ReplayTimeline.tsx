"use client";
// The replay player's timeline (round 1043): the whole game at a glance. Each player's damage as a line in their
// colour (a break where they lost a stock), a mark for each punish at the top (taller for one that took a stock), a
// bar at the bottom for each lost stock, your notes as dashed gold lines, the clip being cut as a shaded band, and where you
// are. Tap or drag anywhere on it to go there.
import { useMemo, useRef } from "react";
import { colourOf } from "@/lib/replayClip";
import { PORT_INK } from "@/lib/replayDraw";
import { damageLines, type Note } from "@/lib/replayReview";
import type { Watch } from "@/lib/replayWatch";

const W = 1000;
const H = 64;

export default function ReplayTimeline({ watch, frame, onSeek, range, notes, label }: { watch: Watch; frame: number; onSeek: (f: number) => void; range: [number, number] | null; notes: Note[]; label: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const n = Math.max(1, watch.frames - 1);
  const x = (f: number) => (f / n) * W;
  const lines = useMemo(
    () => watch.tracks.filter((t) => !t.follower).map((t) => ({ colour: PORT_INK[colourOf(t)], lines: damageLines(t, 500, H - 20) })),
    [watch],
  );
  const portColour = useMemo(() => new Map(watch.tracks.filter((t) => !t.follower).map((t) => [t.port, PORT_INK[colourOf(t)]])), [watch]);
  const seek = (clientX: number) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    onSeek(Math.round(Math.max(0, Math.min(1, (clientX - r.left) / r.width)) * n));
  };
  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className="h-16 w-full cursor-pointer touch-none select-none rounded-md border border-white/15 bg-[#0d0b2a]"
      role="img"
      aria-label={label}
      onPointerDown={(e) => {
        (e.target as Element).setPointerCapture?.(e.pointerId);
        seek(e.clientX);
      }}
      onPointerMove={(e) => e.buttons & 1 && seek(e.clientX)}
    >
      {range && <rect x={x(range[0])} y={0} width={Math.max(2, x(range[1]) - x(range[0]))} height={H} fill="rgba(255,212,71,0.16)" stroke="rgba(255,212,71,0.6)" vectorEffect="non-scaling-stroke" />}
      {lines.map((p, i) =>
        p.lines.map((l, j) => (
          <polyline key={`${i}-${j}`} points={l.map(([a, b]) => `${(a / 500) * W},${b + 12}`).join(" ")} fill="none" stroke={p.colour} strokeOpacity={0.8} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        )),
      )}
      {watch.events.map((e, i) =>
        e.kind === "punish" ? (
          <rect key={i} x={x(e.start)} y={0} width={Math.max(3, x(e.end) - x(e.start))} height={e.killed ? 9 : 5} fill={portColour.get(e.attacker) ?? "#fff"} opacity={e.killed ? 1 : 0.7} />
        ) : (
          <rect key={i} x={x(e.at) - 2} y={H - 10} width={4} height={10} fill={portColour.get(e.port) ?? "#fff"} />
        ),
      )}
      {notes.map((nt, i) => (
        <line key={`n${i}`} x1={x(nt.frame)} x2={x(nt.frame)} y1={10} y2={H - 12} stroke="#ffd447" strokeWidth={2} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      ))}
      <line x1={x(frame)} x2={x(frame)} y1={0} y2={H} stroke="#f0f2ff" strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
