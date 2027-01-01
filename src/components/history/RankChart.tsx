"use client";
// Someone's place in the Rating list at the end of each month (round 1693, after StartSeeder's player pages): first place
// at the top, on a scale where 1 to 2 is as big a step as 50 to 100. Months they weren't listed are gaps. Point at it,
// or use the arrow keys, for a month's place.
import { useState } from "react";

export type RankPoint = { month: string; rank: number | null };
const TICKS = [1, 2, 3, 5, 10, 20, 50, 100, 200];
const H = 120;

export default function RankChart({ points, label }: { points: RankPoint[]; label: string }) {
  const [at, setAt] = useState<number | null>(null);
  const ranks = points.flatMap((p) => (p.rank ? [p.rank] : []));
  if (ranks.length < 3) return null;
  const best = Math.min(...ranks);
  const worst = Math.max(...ranks);
  // The marks around their range: the last one at or over their best, the first at or under their worst.
  const top = TICKS.findLastIndex((x) => x <= best);
  const under = TICKS.findIndex((x) => x >= worst);
  const ticks = TICKS.slice(under === top ? Math.max(0, top - 1) : top, (under < 0 ? TICKS.length - 1 : under === top && !top ? 1 : under) + 1);
  const lo = Math.log(ticks[0]);
  const hi = Math.log(ticks.at(-1)!);
  // Rounded: the server's and the browser's Math.log differ in the last digits, and React would complain.
  const y = (r: number) => Math.round((8 + ((Math.log(r) - lo) / (hi - lo)) * (H - 16)) * 10) / 10;
  const x = (i: number) => Math.round((i / (points.length - 1)) * 10000) / 100;
  // A line for each run of months they were listed.
  const runs: string[][] = [];
  points.forEach((p, i) => {
    if (!p.rank) return;
    if (!i || !points[i - 1].rank) runs.push([]);
    runs.at(-1)!.push(`${x(i)},${y(p.rank)}`);
  });
  const last = points.findLastIndex((p) => p.rank);
  const on = at ?? last;
  const shown = points[on];
  const step = (by: number) => setAt(Math.max(0, Math.min(points.length - 1, on + by)));
  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="flex items-baseline justify-between gap-3 text-meta text-muted">
        <span>{label}</span>
        <span className="fig shrink-0"><b>{shown.rank ? `#${shown.rank}` : "–"}</b> {shown.month}</span>
      </figcaption>
      <div className="flex gap-2">
        <div aria-hidden className="relative w-9 shrink-0 text-meta tabular-nums text-muted" style={{ height: H }}>
          {ticks.map((r) => <span key={r} className="absolute right-0 -translate-y-1/2 leading-none" style={{ top: y(r) }}>#{r}</span>)}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={points.length - 1}
          aria-valuenow={on}
          aria-valuetext={`${shown.month}: ${shown.rank ? `#${shown.rank}` : "–"}`}
          className="relative min-w-0 flex-1 touch-pan-y"
          style={{ height: H }}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            setAt(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - box.left) / box.width) * (points.length - 1)))));
          }}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={(e) => {
            const by = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : 0;
            if (!by) return;
            e.preventDefault();
            step(by);
          }}
        >
          <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full overflow-visible text-[var(--chart)]">
            {ticks.map((r) => <line key={r} x1={0} x2={100} y1={y(r)} y2={y(r)} stroke="var(--chart-track)" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
            {at !== null && <line x1={x(on)} x2={x(on)} y1={0} y2={H} stroke="var(--muted)" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
            {/* A month on its own is a dot: the same point twice, with round ends. */}
            {runs.map((r) => <polyline key={r[0]} points={(r.length > 1 ? r : [r[0], r[0]]).join(" ")} fill="none" stroke="currentColor" strokeWidth={r.length > 1 ? 2 : 5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
          </svg>
          {shown.rank && <span aria-hidden className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--chart)] ring-2 ring-[var(--card-bg)]" style={{ left: `${x(on)}%`, top: y(shown.rank) }} />}
        </div>
      </div>
      <div aria-hidden className="flex justify-between pl-11 text-meta text-muted">
        <span>{points[0].month}</span>
        <span>{points.at(-1)!.month}</span>
      </div>
    </figure>
  );
}
