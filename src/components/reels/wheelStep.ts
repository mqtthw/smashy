// One turn of the mouse wheel, or one flick on a trackpad, moves Reels by one clip (round 1625). Left to itself Chrome moved
// the page by the wheel's 100 pixels and slid back to the same clip, because that's less than half a screen.
export type WheelState = { sum: number; last: number; size: number; steppedAt: number | null };
export const wheelStart = (): WheelState => ({ sum: 0, last: -Infinity, size: 0, steppedAt: null });

const PAUSE = 150; // ms without wheel events: the next one is a new gesture
const HOLD = 450; // ms after a step during which the same gesture can't step again (about as long as the slide takes)

/** Takes in one wheel event (`dy` in pixels, `at` in ms) and says which way to move: 1 next, -1 previous, 0 stay. */
export function wheelStep(s: WheelState, dy: number, at: number): 1 | -1 | 0 {
  const size = Math.abs(dy);
  const held = s.steppedAt !== null && at - s.steppedAt < HOLD;
  // A trackpad keeps sending ever smaller moves after the fingers leave: those belong to the flick that already moved a
  // clip. A wheel that keeps turning sends full-size notches, and each may move one more clip.
  const fresh = at - s.last > PAUSE || (size >= 60 && size >= s.size);
  if (s.steppedAt !== null && !held && fresh) {
    s.steppedAt = null;
    s.sum = 0;
  } else if (at - s.last > PAUSE) s.sum = 0;
  s.last = at;
  s.size = size;
  if (s.steppedAt !== null) return 0;
  s.sum += dy;
  if (Math.abs(s.sum) < 30) return 0;
  s.steppedAt = at;
  return s.sum > 0 ? 1 : -1;
}
