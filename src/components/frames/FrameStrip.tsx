// A move as its frames, left to right (round 1689): waiting, each hit in its color, the rest, and pale once it can be
// interrupted; a line on top where the character can't be hit. One box a run of frames, so a page of fifty stays light.
import { GRAB_COLOR, HIT_COLORS, isGrab, strip, type FrameMove } from "@/lib/frameData";

export default function FrameStrip({ move }: { move: FrameMove }) {
  const runs = strip(move);
  const total = runs.reduce((n, r) => n + r.n, 0);
  const grab = isGrab(move);
  return (
    <span aria-hidden="true" className="fr-strip" style={{ "--frames": total } as React.CSSProperties}>
      {runs.map((r) => (
        <span key={r.from} data-kind={r.kind} data-safe={r.safe || undefined} style={{ flexGrow: r.n, ...(r.kind === "hit" ? { background: grab ? GRAB_COLOR : HIT_COLORS[(r.hit ?? 0) % HIT_COLORS.length] } : {}) }} />
      ))}
    </span>
  );
}
