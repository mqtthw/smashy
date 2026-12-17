"use client";
// Move history lanes (round 1530, Matthew: "take inspiration" from NEO!'s replay review): under the replay, one lane
// per player with the moves they made in the 1.5 seconds before and after now, named the way the player cards name
// them. Tap a move to go to its first frame. Only what happened: no ratings, no "better" moves (Smashy makes no such
// calls). The joining of frames into moves is lib/moveLanes.ts.
import { useMemo } from "react";
import { colourOf } from "@/lib/replayClip";
import { PORT_INK, actionLabel } from "@/lib/replayDraw";
import { figurePick, type ReplayFigures } from "@/lib/replayFigures";
import { laneSegments } from "@/lib/moveLanes";
import type { Track, Watch } from "@/lib/replayWatch";

const SPAN = 90; // frames either side of now: 1.5 seconds
const MIN_LABEL = 9; // a move shorter than this shows its name on hover only: a few letters read as noise

export default function MoveLanes({ watch, people, figures, frame, onSeek, label }: { watch: Watch; people: Track[]; figures: Record<number, ReplayFigures | null>; frame: number; onSeek: (f: number) => void; label: string }) {
  const from = frame - SPAN;
  const width = SPAN * 2 + 1;
  const lanes = useMemo(
    () =>
      people.map((tr) => ({
        tr,
        colour: PORT_INK[colourOf(tr)],
        segs: laneSegments(watch.frames, from, frame + SPAN, tr.present, tr.state, (i) => actionLabel(figurePick(figures[tr.kind[i]] ?? null, watch.tracks, tr, i)?.anim)),
      })),
    [people, figures, watch, from, frame],
  );
  return (
    <section className="flex flex-col gap-1" aria-label={label}>
      <span className="text-meta font-semibold uppercase tracking-wide text-muted">{label}</span>
      {lanes.map(({ tr, colour, segs }) => (
        <div key={tr.port} className="flex items-center gap-2">
          <span className="w-16 shrink-0 truncate text-meta font-bold" style={{ color: colour }} title={tr.name}>
            {tr.name}
          </span>
          <div className="relative h-7 flex-1 overflow-hidden rounded-md border border-white/15 bg-[#0d0b2a]">
            {segs.map((s) => {
              const left = ((s.start - from) / width) * 100;
              const w = ((s.end - s.start + 1) / width) * 100;
              const ahead = s.start > frame;
              return (
                <button
                  key={s.start}
                  type="button"
                  onClick={() => onSeek(s.start)}
                  title={`${s.label} · ${s.end - s.start + 1}f`}
                  className="absolute inset-y-0 overflow-hidden whitespace-nowrap border-r border-black/40 px-1 text-left text-[11px] font-semibold leading-7 text-white"
                  style={{ left: `${left}%`, width: `${w}%`, background: colour, opacity: ahead ? 0.35 : s.end < frame ? 0.7 : 0.95 }}
                >
                  {s.end - s.start + 1 >= MIN_LABEL ? s.label : null}
                </button>
              );
            })}
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white" />
          </div>
        </div>
      ))}
    </section>
  );
}
