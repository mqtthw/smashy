// Wobble (round 1663): the Ice Climbers' grab infinite as a rhythm game. Popo holds and pummels, Nana tilts, in turn;
// keep the presses coming and the opponent never gets out.
//
// Round 1666 (Matthew: "Speed, gameplay, feel, and look should all match with the same input timing"): this is the
// game's own hold, frame by frame, as recorded from Melee (NTSC 1.02) running with scripted presses (the recordings are
// tests/fixtures/meleeTiming.json, and tests/unit/powershieldWobble.test.ts plays each one again here). Frame 0 is the
// first press.
// - The grab's time runs out a frame at a time: 52 are left at the first press, against an opponent at 0% who doesn't
//   mash. It stands still while a hit freezes them. Once it's gone they get out the moment they're not being hit.
// - A press starts Popo's pummel at once: it hits 12 frames in and he's free again on his 25th. Nana sees every press 6
//   frames late: her forward tilt hits on its 6th frame and she's free on its 28th. A press while they're busy is lost.
// - A hit freezes the one who hit, the one hit and whoever holds them (damage / 3 + 3 frames), then has the opponent in
//   a 20-frame animation they can't leave.
// - The pummel does 3 and the tilt 4 (its 8, halved against someone held), less each time a move is among the last nine.
// So presses 16 to 22 frames apart hold for ever, 15 is too fast and 23 too slow. SmashWiki's Wobbling page gives the
// rhythm as "exactly 200 BPM", one every 18 frames.
//
// Not the game's: the hold starts with the climbers already out of step (Nana still busy as the first press comes), the
// hard part of starting one, and the grab's time doesn't run before that press.
//
// Judged on the time between presses, so a screen's or keyboard's delay, the same on every press, cancels out.
//
// Pure: presses in, the hold on any frame out.

export const FRAME = 1000 / 60;
export const BPM = 200;
/** Frames, and ms, between presses at the right rhythm. */
export const BEAT_FRAMES = 18;
export const BEAT_MS = BEAT_FRAMES * FRAME;
/** The gaps that hold for ever, in frames. */
export const HOLDS = [16, 22] as const;
/** The grab's time left at the first press. */
const GRAB = 52;
export type Climber = "pummel" | "tilt";
/** Damage to someone held. */
export const DAMAGE: Record<Climber, number> = { pummel: 3, tilt: 4 };
/** Each move's frame that hits, and the one its climber is free on. */
export const MOVES = { pummel: { hit: 12, free: 25, end: 25 }, tilt: { hit: 6, free: 28, end: 33 } } as const;
export const NANA_LATE = 6;
/** The frame Nana can act again after the split. */
const NANA_FREE = 10;
const HURT = 20;
/** A round is done at 300%: where, SmashWiki says, events that allow it usually make you stop. */
export const GOAL_PERCENT = 300;
/** The click stops after this many presses, and the notes after this many. */
export const CLICK_UNTIL = 16;
export const NOTES_UNTIL = 32;

/** What a move used again loses, by its place among the last nine that hit (pl_80088F6C's table). */
const STALE = [0.09, 0.08, 0.07, 0.06, 0.05, 0.04, 0.03, 0.02, 0.01];
/** Frames a hit freezes both sides (its own frame the first). */
export const freezeOf = (damage: number) => Math.floor(damage / 3 + 3);

export type Hit = { at: number; by: Climber; damage: number };
export type Hold = {
  hits: Hit[];
  /** What each press did, and presses that did nothing: both climbers were still busy. */
  moves: { at: number; by: Climber }[];
  wasted: number[];
  /** The frame the opponent got out, or null. */
  out: number | null;
  percent: number;
  /** Each one's animation frame (0 is its first), and what they're in. */
  popo: { act: "hold" | "pummel" | "out"; n: number };
  nana: { act: "stand" | "tilt"; n: number };
  fox: { act: "held" | "hurt" | "out"; n: number };
  /** Frames of the last hit's freeze still to come, and whose it was. */
  frozen: number;
};

/** The hold on frame `until`, from the frames of the presses (the first is 0). */
export function playHold(presses: readonly number[], until: number, nanaFree = NANA_FREE): Hold {
  const h: Hold = { hits: [], moves: [], wasted: [], out: null, percent: 0, popo: { act: "hold", n: 0 }, nana: { act: "stand", n: 0 }, fox: { act: "held", n: 0 }, frozen: 0 };
  const pressed = new Set(presses);
  const queue: Climber[] = [];
  const did = new Map<number, boolean>(); // presses, and whether either climber moved
  let left = GRAB + 1;
  let nanaStops = 0;
  let popoStops = 0;
  let chained = false; // a tilt straight out of the last one counts as the same move (its staleness)
  const land = (at: number, by: Climber) => {
    const worn = queue.reduce((sum, m, i) => sum + (m === by ? STALE[i] : 0), 0);
    const damage = DAMAGE[by] * (1 - worn);
    if (by === "pummel" || !chained) {
      queue.unshift(by);
      queue.length = Math.min(queue.length, STALE.length);
    }
    h.hits.push({ at, by, damage });
    h.percent += damage;
    h.fox = { act: "hurt", n: 0 };
    h.frozen = Math.max(h.frozen, freezeOf(damage));
    popoStops = h.frozen;
    if (by === "tilt") nanaStops = h.frozen;
  };
  for (let f = 0; f <= until; f++) {
    // Everyone a frame on, but for those the last hit still holds still.
    if (h.frozen > 0) h.frozen--;
    if (popoStops > 0) popoStops--;
    if (nanaStops > 0) nanaStops--;
    const fox = h.fox.act;
    if (!h.frozen) {
      if (f > 0) h.fox.n++;
      if (h.out === null) left--;
      if (fox === "held" && left <= 0 && h.out === null) {
        h.out = f;
        h.fox = { act: "out", n: 0 };
        h.popo = { act: "out", n: 0 };
      } else if (fox === "hurt" && h.fox.n >= HURT) h.fox = { act: "held", n: 0 };
    }
    if (!popoStops && !(h.out === f)) {
      if (f > 0) h.popo.n++;
      if (h.popo.act === "pummel" && h.popo.n >= MOVES.pummel.free) h.popo = { act: "hold", n: 0 };
    }
    if (!nanaStops) {
      if (f > 0) h.nana.n++;
      if (h.nana.act === "tilt" && h.nana.n >= MOVES.tilt.end) h.nana = { act: "stand", n: 0 };
    }
    // The presses.
    if (pressed.has(f) && h.out === null) {
      did.set(f, false);
      if (h.popo.act === "hold" && !popoStops) {
        h.popo = { act: "pummel", n: 0 };
        h.moves.push({ at: f, by: "pummel" });
        did.set(f, true);
      }
    }
    const seen = f - NANA_LATE;
    if (pressed.has(seen) && f >= nanaFree && !nanaStops && (h.out === null || h.out > seen) && (h.nana.act === "stand" || h.nana.n >= MOVES.tilt.free)) {
      chained = h.nana.act === "tilt";
      h.nana = { act: "tilt", n: 1 };
      h.moves.push({ at: seen, by: "tilt" });
      did.set(seen, true);
    }
    // The hits: nobody's there to hit once they're out.
    if (h.out === null) {
      const pummel = h.popo.act === "pummel" && h.popo.n === MOVES.pummel.hit && !popoStops;
      const tilt = h.nana.act === "tilt" && h.nana.n === MOVES.tilt.hit && !nanaStops;
      if (pummel) land(f, "pummel");
      if (tilt) land(f, "tilt");
    }
  }
  // A press Nana hasn't seen yet isn't lost yet.
  h.wasted = [...did].filter(([at, moved]) => !moved && at + NANA_LATE <= Math.min(until, h.out ?? until)).map(([at]) => at);
  h.moves.sort((a, b) => a.at - b.at);
  return h;
}

/** The last frame a press can come on and still keep them, as things stand: a pummel lands 12 frames after its press. */
export function pressBy(presses: readonly number[], now: number): number | null {
  const h = playHold(presses, now + 80);
  return h.out === null ? null : h.out - MOVES.pummel.hit - 1;
}

/** The opponent's percent as the game shows it. */
export const shownPercent = (h: Hold): number => Math.floor(h.percent + 1e-6);

/** How it ended: the goal reached, a press just before the end that came too soon and did nothing, or simply too long a gap. */
export function whyOver(h: Hold): "goal" | "fast" | "slow" {
  if (shownPercent(h) >= GOAL_PERCENT) return "goal";
  return h.wasted.some((w) => w > (h.out ?? 0) - 45) ? "fast" : "slow";
}

/** The rhythm kept: presses a minute, and how far a usual gap was from the average one (ms). Null under 4 presses. */
export function rhythm(presses: readonly number[]): { bpm: number; off: number } | null {
  if (presses.length < 4) return null;
  const gaps = presses.slice(1).map((x, i) => x - presses[i]);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  return { bpm: Math.round(60_000 / mean), off: Math.round(gaps.reduce((a, b) => a + Math.abs(b - mean), 0) / gaps.length) };
}
