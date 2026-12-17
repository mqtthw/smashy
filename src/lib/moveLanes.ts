// Move history lanes (round 1530, inspired by NEO!'s replay review): what each player did around the current moment,
// as a run of named moves ("Dash → Crouch → Shield → On ledge"). Only what happened, never what should have.
// Shared by the replay player; kept free of drawing code so it can be tested.

export type LaneSegment = { start: number; end: number; label: string };

/**
 * The moves one player made from frame `from` to `to` (both kept inside the replay), joined where the name stays the
 * same (shield up, held and dropped is one "Shield"). `labelAt` names the move at a frame and is asked only where the
 * action state changes, so a three-second window costs a few dozen lookups, not 180. Frames the player isn't in the game
 * (between stocks) break the run.
 */
export function laneSegments(
  frames: number,
  from: number,
  to: number,
  present: ArrayLike<number>,
  state: ArrayLike<number>,
  labelAt: (frame: number) => string | null,
): LaneSegment[] {
  const out: LaneSegment[] = [];
  const a = Math.max(0, Math.floor(from));
  const b = Math.min(frames - 1, Math.floor(to));
  let cur: LaneSegment | null = null;
  for (let i = a; i <= b; i++) {
    if (!present[i]) {
      cur = null;
      continue;
    }
    if (cur && state[i] === state[i - 1]) {
      cur.end = i;
      continue;
    }
    const label = labelAt(i);
    if (!label) {
      cur = null;
      continue;
    }
    if (cur && cur.label === label && cur.end === i - 1) cur.end = i;
    else out.push((cur = { start: i, end: i, label }));
  }
  return out;
}
