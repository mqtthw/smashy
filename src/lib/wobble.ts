// Wobble (round 1663): the Ice Climbers' grab infinite as a rhythm game. One climber holds and pummels, the partner
// tilts, in turn; keep the presses coming and the opponent never gets out.
//
// The game's (Melee, NTSC 1.02, from the disc and the decompilation):
// - While a held fighter is in the "hit while held" animation they can't get out, however long the grab has run or how
//   hard they mash (ftCo_CaptureDamage*_Anim never lets go; only ftCo_CaptureWait*_Anim does). That animation is 20
//   frames for every one of the 21 characters read. A hit also freezes both sides first: a 3 damage pummel, 4 frames
//   (damage / 3 + 3). So the next hit has HOLD = 24 frames to come.
// - The pummel keeps its climber busy 25 frames, the forward tilt 28 (then it can be cut short), each plus its own
//   freeze (4, and 5 for 8 damage): 29 and 33. A press before that does nothing: Melee keeps no early presses.
// SmashWiki's Wobbling page gives the rhythm as "exactly 200 BPM", a hit every 18 frames, which sits between the two
// limits above: about 16 frames a press is as fast as the climbers go, 24 is as slow as the hold lasts.
//
// Not the game's: the climbers are already split up (the hard part of starting one), each hit comes equally long after its
// press, and the opponent gets out the moment there's a gap (in the game: once their grab time has run out).
//
// Judged on the time between presses, so a screen's or keyboard's delay, the same on every press, cancels out.
//
// Pure: the hold, one press at a time.

export const FRAME = 1000 / 60;
export const BPM = 200;
/** Frames, and ms, between presses at the right rhythm. */
export const BEAT_FRAMES = 18;
export const BEAT_MS = BEAT_FRAMES * FRAME;
/** Frames the next hit has before the opponent is out. */
export const HOLD = 24;
/** Frames each climber is busy after a press. */
export const BUSY = { pummel: 29, tilt: 33 } as const;
export type Climber = keyof typeof BUSY;
/** Damage: the pummel's 3 and the forward tilt's 8 (the disc). The game weakens a move used again and again; not here. */
export const DAMAGE = { pummel: 3, tilt: 8 } as const;
/** A round is done at 300%: where, SmashWiki says, events that allow it usually make you stop. */
export const GOAL_PERCENT = 300;
/** The click stops after this many hits, and the notes after this many. */
export const CLICK_UNTIL = 16;
export const NOTES_UNTIL = 32;

export type Hold = {
  /** Each hit's press (ms) and who hit. */
  hits: { at: number; by: Climber }[];
  /** Presses that did nothing: both climbers were still busy. */
  wasted: number[];
  /** When each climber can act again (ms). */
  free: Record<Climber, number>;
};
export const newHold = (): Hold => ({ hits: [], wasted: [], free: { pummel: -Infinity, tilt: -Infinity } });

/** When the opponent gets out if no other hit comes (ms), or null before the first. */
export const outAt = (h: Hold): number | null => (h.hits.length ? h.hits[h.hits.length - 1].at + HOLD * FRAME : null);
/** Whether they're out by `now`. */
export const isOut = (h: Hold, now: number): boolean => {
  const at = outAt(h);
  return at !== null && now > at + 0.5; // (half a millisecond for rounding)
};

/** A press at `at` (ms): the free climber who has waited longest hits; the pummel goes first. Null when nobody's free. */
export function pressHold(h: Hold, at: number): Climber | null {
  if (isOut(h, at)) return null;
  const free = (Object.keys(BUSY) as Climber[]).filter((c) => h.free[c] <= at + 0.5).sort((a, b) => h.free[a] - h.free[b]);
  const by = h.hits.length ? free[0] : "pummel";
  if (!by) {
    h.wasted.push(at);
    return null;
  }
  h.hits.push({ at, by });
  h.free[by] = at + BUSY[by] * FRAME;
  return by;
}

/** The opponent's percent. */
export const holdPercent = (h: Hold): number => h.hits.reduce((sum, x) => sum + DAMAGE[x.by], 0);

/** How it ended: the goal reached, a press that came too soon and did nothing, or simply too long a gap. */
export function whyOver(h: Hold): "goal" | "fast" | "slow" {
  if (holdPercent(h) >= GOAL_PERCENT) return "goal";
  const last = h.hits.at(-1)?.at ?? 0;
  return h.wasted.some((w) => w > last) ? "fast" : "slow";
}

/** The rhythm kept: presses a minute, and how far a usual gap was from the average one (ms). Null under 4 hits. */
export function rhythm(h: Hold): { bpm: number; off: number } | null {
  if (h.hits.length < 4) return null;
  const gaps = h.hits.slice(1).map((x, i) => x.at - h.hits[i].at);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  return { bpm: Math.round(60_000 / mean), off: Math.round(gaps.reduce((a, b) => a + Math.abs(b - mean), 0) / gaps.length) };
}
