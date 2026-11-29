// The replay player's review tools (round 1043, Matthew: "everything a player could ask for; for analysis and vod
// review as well as sharing gameplay"): jumping between punishes and lost stocks, a clip round a punish, the
// timeline's damage lines, time stamps, and notes kept in the browser with each replay. Pure rules; the player is
// components/slippi/ReplayPlayer.tsx.
import { MAX_CLIP_FRAMES } from "./replayClip";
import type { ReplayEvent, Track, Watch } from "./replayWatch";

/** Frames of lead-in before a punish's first hit when jumping to it, so you see how it started. */
export const LEAD_IN = 45;

/** The frame a moment starts on (a punish's first hit, or the frame a stock was lost). */
export const momentAt = (e: ReplayEvent) => (e.kind === "punish" ? e.start : e.at);

/** Which moments count: all, only one player's punishes (and their opponents' lost stocks), or kills only. */
export type MomentFilter = { port: number | null; killsOnly: boolean };
export function keepMoment(e: ReplayEvent, f: MomentFilter): boolean {
  if (e.kind === "stock") return !f.killsOnly && (f.port === null || e.port !== f.port);
  return (f.port === null || e.attacker === f.port) && (!f.killsOnly || e.killed);
}

/**
 * The frame to jump to from `frame` for the next (`dir` 1) or previous (-1) punish that passes the filter, with its
 * lead-in; null when there's none that way. Going back from inside a punish's lead-in goes to the one before it.
 */
export function jumpTo(events: ReplayEvent[], frame: number, dir: 1 | -1, f: MomentFilter = { port: null, killsOnly: false }): number | null {
  const starts = events.filter((e) => e.kind === "punish" && keepMoment(e, f)).map((e) => Math.max(0, momentAt(e) - LEAD_IN));
  if (dir === 1) return starts.find((s) => s > frame) ?? null;
  for (let i = starts.length - 1; i >= 0; i--) if (starts[i] < frame - 5) return starts[i];
  return null;
}

/** A clip round a punish: from its lead-in to a second after its last hit, at most the longest clip. */
export function clipAround(e: Extract<ReplayEvent, { kind: "punish" }>, frames: number): [number, number] {
  const from = Math.max(0, e.start - LEAD_IN);
  const to = Math.min(frames - 1, e.end + 60, from + MAX_CLIP_FRAMES - 1);
  return [from, to];
}

/** A clip's range from two marks in either order, or why it can't be one. */
export function clipRange(a: number | null, b: number | null): { range: [number, number] } | { problem: "missing" | "short" | "long" } {
  if (a === null || b === null) return { problem: "missing" };
  const [from, to] = a <= b ? [a, b] : [b, a];
  if (to - from + 1 < 30) return { problem: "short" };
  if (to - from + 1 > MAX_CLIP_FRAMES) return { problem: "long" };
  return { range: [from, to] };
}

/** Time into the game at a frame of the replay (the replay's own frame 0 is when the clock starts): "1:05.25". */
export function gameTime(frame: number, firstFrame: number, fraction = false): string {
  const at = Math.max(0, frame + firstFrame) / 60;
  const m = Math.floor(at / 60);
  const s = at - m * 60;
  return `${m}:${(fraction ? s.toFixed(2) : String(Math.floor(s))).padStart(fraction ? 5 : 2, "0")}`;
}

/**
 * A player's damage across the replay as points for the timeline, `width` wide and `height` tall, 0% at the bottom and
 * `top`% at the top; a gap (a new line) where they're out (a lost stock).
 */
export function damageLines(t: Track, width: number, height: number, top = 150): [number, number][][] {
  const n = t.percent.length;
  const lines: [number, number][][] = [];
  let line: [number, number][] = [];
  const step = Math.max(1, Math.floor(n / Math.max(1, width)));
  for (let i = 0; i < n; i += step) {
    if (!t.present[i]) {
      if (line.length) lines.push(line);
      line = [];
      continue;
    }
    const x = (i / Math.max(1, n - 1)) * width;
    const y = height - (Math.min(top, t.percent[i]) / top) * height;
    if (line.length && i > 0 && t.percent[i] < t.percent[i - step] - 20) {
      lines.push(line);
      line = [];
    }
    line.push([x, y]);
  }
  if (line.length) lines.push(line);
  return lines;
}

/** Where a replay's notes are kept in the browser: its stage, length and players say which replay it is. */
export const notesKey = (w: Pick<Watch, "stageId" | "firstFrame" | "frames" | "tracks">) =>
  `replay.notes.${w.stageId}.${w.firstFrame}.${w.frames}.${w.tracks.map((t) => `${t.port}${t.code ?? t.name}`).join("|")}`.slice(0, 200);

export type Note = { frame: number; text: string };
/** Notes as stored (a JSON list), cleaned: in order, short, at most 200. */
export function readNotes(stored: string): Note[] {
  try {
    const v = JSON.parse(stored) as unknown;
    if (!Array.isArray(v)) return [];
    return v
      .filter((n): n is Note => !!n && typeof n.frame === "number" && Number.isFinite(n.frame) && typeof n.text === "string" && n.text.trim() !== "")
      .map((n) => ({ frame: Math.max(0, Math.floor(n.frame)), text: n.text.slice(0, 280) }))
      .sort((a, b) => a.frame - b.frame)
      .slice(0, 200);
  } catch {
    return [];
  }
}
