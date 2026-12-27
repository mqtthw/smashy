// The power shield trainer (round 1663; a first one lived in rounds 951 to 955, see lib/tapDelay.ts for why it went and
// what's different now; round 1664, the real fighters and moves; round 1666, Matthew: "Speed, gameplay, feel, and look
// should all match with the same input timing"). Raise the shield so that the hit meets it in its first few frames.
//
// This is the game's own timing, frame by frame, as recorded from Melee (NTSC 1.02) running with scripted presses
// (the recordings are tests/fixtures/meleeTiming.json, and tests/unit/powershieldWobble.test.ts plays
// each one again here). Frame 0 is the attacker's first; a press on a frame has the shield up on that same frame.
// - A laser that meets the shield in its first 2 frames is reflected; an attack in its first 4 is power shielded.
// - A shield stays up 8 frames at least, takes 16 to drop, and can't come back in the first 15 of those. So letting go
//   too soon, or tapping early, leaves Marth open, and a second well-timed press still counts.
//
// Falco's lasers come first (Matthew: "the falco lasers powershielding should be the priority, lowest lasers, high lasers,
// mid lasers, but all lasers need to hit"). They're fired from a short hop, as players do, and how high one flies is only when
// he fires: HOPS has seven heights, each recorded at six distances. Higher ones (over 17 units) fly over a raised shield, so
// no one can power shield them, and aren't dealt. A shield held a long time is small enough for the higher ones to get over
// and hit Marth: that's the game's too.
//
// Not the game's: how far away the shooter stands (whole frames of flight, from distances where a press counts on exactly two
// frames: in Melee it's one to three, by where the laser is as it arrives) and the waits.
//
// Pure: the next try, and what becomes of Marth.

export const PS_ROUND = 10;
/** `laser`: Falco's, from a short hop; `fox`: Fox's, standing; `swing`: slow, strong attacks. */
export type PsMode = "laser" | "fox" | "swing";
/** The shield frames that count: a projectile's 2, an attack's 4. */
export const PS_WINDOW: Record<PsMode, number> = { laser: 2, fox: 2, swing: 4 };
/**
 * Falco's short-hop lasers, lowest first. `fire`: the frame he presses B, counted from the jump's press, which is all that
 * decides the height; `y`: how high it flies; `gap`: units between him and Marth besides the laser's flight; `travel`: the
 * frames it can fly. It leaves 12 frames after the B press, at 5 units a frame.
 */
export type PsHeight = "low" | "mid" | "high";
export type PsHop = { fire: number; y: number; height: PsHeight; gap: number; travel: readonly number[] };
const FLIGHTS = [8, 9, 10, 11, 12, 13] as const;
export const HOPS: readonly PsHop[] = [
  { fire: 18, y: 5.81, height: "low", gap: 16, travel: FLIGHTS },
  { fire: 17, y: 7.99, height: "low", gap: 17, travel: FLIGHTS },
  { fire: 16, y: 10, height: "mid", gap: 17, travel: FLIGHTS },
  { fire: 15, y: 11.84, height: "mid", gap: 17, travel: FLIGHTS },
  { fire: 14, y: 13.51, height: "mid", gap: 16, travel: FLIGHTS },
  { fire: 13, y: 15.01, height: "high", gap: 16, travel: FLIGHTS },
  { fire: 12, y: 16.34, height: "high", gap: 15, travel: [10, 12, 13] },
];
export const HEIGHTS: readonly PsHeight[] = ["low", "mid", "high"];
export const FALCO = { crouch: 5, draw: 4, out: 12, speed: 5, muzzle: 14.64 } as const;
/** The frame his short hop lands: a frame later when he fired early. */
export const hopLands = (hop: PsHop) => (hop.fire <= 13 ? 31 : 30);
/** How high he is on frame `f`: up at 1.9 a frame, slowing by 0.17 a frame. */
export function hopHeight(hop: PsHop, f: number): number {
  const k = Math.floor(f) - FALCO.crouch + 1;
  return k <= 0 || f >= hopLands(hop) ? 0 : 1.9 * k - (0.17 * k * (k - 1)) / 2;
}
/**
 * The frame a reflected laser gets back to him, or null when it goes over: he's low as he lands and takes until frame 48, 52
 * or 55 to be tall enough for the three highest.
 */
export function hopReturn(hop: PsHop, travel: number): number | null {
  const [lead, tall] = [hop.fire + FALCO.out + travel, { 14: 48, 13: 52, 12: 55 }[hop.fire] ?? 0];
  const at = Math.max(tall, lead + travel + 2);
  return at <= lead + travel + 8 ? at : null;
}
/** Fox's, standing. `out`: frames to the shot; `speed`: units a frame; `muzzle`: where it appears, ahead and up; `loop`, `end`,
 *  `stand`: the frames his next animations start. */
export const FOX = { out: 11, speed: 7, travel: [6, 9], muzzle: [16.47, 7.68], loop: 6, end: 16, stand: 40 } as const;
/**
 * The slow, strong attacks from 24 units away: the animation, the frame it meets a shield and Marth himself, how long
 * the shield freezes both and holds Marth (`stun`: frames from the hit until he can act), how fast each is pushed back
 * at first, and how much of that the attacker loses a frame.
 */
export const SWINGS = {
  "captain-falcon": { state: "SpecialN", hit: 52, body: 52, freeze: 9, stun: 19, push: 1.32, back: 1.33, slow: 0.087 },
  bowser: { state: "AttackS4", hit: 28, body: 29, freeze: 10, stun: 21, push: 1.374, back: 1.42, slow: 0.066 },
  "donkey-kong": { state: "AttackS4S", hit: 21, body: 21, freeze: 9, stun: 19, push: 1.212, back: 1.19, slow: 0.088 },
  ganondorf: { state: "AttackS4S", hit: 20, body: 20, freeze: 9, stun: 19, push: 1.32, back: 1.345, slow: 0.075 },
} as const;
export type Swinger = keyof typeof SWINGS;
export const SWING_DISTANCE = 24;
const LASER_SHIELD = { freeze: 3, stun: 5, push: 0.35, hard: 0.58 } as const;
/** How long before the attacker starts (ms): random, so it can't be counted. */
export const PS_WAIT_MIN = 700;
export const PS_WAIT_MAX = 2200;
export const FRAME_MS = 1000 / 60;
/**
 * Melee's own delay from a press to seeing what it did, on a GameCube and a tube television: about 62 ms (Notebookcheck's
 * figure for the console). A press here counts as if it had that delay in place of the player's own (lib/tapDelay.ts), so
 * the moment to press, against what's on screen, is the one they'd need at a setup.
 */
export const CONSOLE_DELAY = 62;
export const pressedAt = (at: number, delay: number) => at - delay + CONSOLE_DELAY;

/** One try. `lead`: whole frames from the move's start to it reaching Marth; `travel`: how many of them a shot flies. */
export type PsTry = { wait: number; lead: number } & (
  | { mode: "laser"; who: "falco"; hop: PsHop; travel: number }
  | { mode: "fox"; who: "fox"; travel: number }
  | { mode: "swing"; who: Swinger }
);

/** The next try. `height`: only Falco's lasers that high. */
export function nextTry(mode: PsMode, random: () => number, height: PsHeight | null = null): PsTry {
  const pick = <T,>(list: readonly T[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const wait = Math.round(PS_WAIT_MIN + random() * (PS_WAIT_MAX - PS_WAIT_MIN));
  if (mode === "swing") {
    const who = pick(Object.keys(SWINGS) as Swinger[]);
    return { mode, who, wait, lead: SWINGS[who].hit };
  }
  if (mode === "fox") {
    const [least, most] = FOX.travel;
    const travel = pick(Array.from({ length: most - least + 1 }, (_, i) => least + i));
    return { mode, who: "fox", wait, travel, lead: FOX.out + travel };
  }
  // A low, mid or high one first, so each comes as often.
  const high = height ?? pick(HEIGHTS);
  const hop = pick(HOPS.filter((h) => h.height === high));
  const travel = pick(hop.travel);
  return { mode, who: "falco", hop, wait, travel, lead: hop.fire + FALCO.out + travel };
}

/** One press: the frame it came and the frame it was let go (null: still held). */
export type PsHold = { down: number; up: number | null };
/** What the hit met: `kind`, on which frame, and for a shield which of its frames (1: the press's own). */
export type PsMeet = { kind: "reflect" | "power" | "block" | "hit"; at: number; frame: number; press: number | null; /** It got over a shield held so long it was small. */ over?: boolean };
/** What Marth is doing on a frame, for how many frames, how far he's slid, and his shield's health (60 when full). */
export type PsMarth = { act: "stand" | "shield" | "stun" | "drop" | "hit"; n: number; slid: number; /** Frames since the shield came up. */ age: number; health: number };

/** The bubble: its middle's height and its size by its health (lib/timingArt.ts shieldSize, for Marth), and the laser's own radius. */
const BUBBLE_Y = 8.35;
const LASER_RADIUS = 1.05;
const shieldRadius = (health: number) => ((0.425 * health) / 60 + 0.15) * 11.75 * 1.15;
const MIN_UP = 8;
const DROP = 16;
const NO_SHIELD = 15;
/** Falco's laser has him flinch for this long. */
export const FLINCH = 14;
export const FULL_SHIELD = 60;
/** What a shield loses while it's up and gains while it's not, a frame, and what a block takes. */
const WEAR = 0.28;
const MEND = 0.07;
const BLOCK_COST = { laser: 1.4, "captain-falcon": 14, ganondorf: 14, bowser: 14.7, "donkey-kong": 13.3 } as const;
/** Marth's grip on the floor, units a frame each frame (PlMs.dat), twice that while he's pushed faster than he walks. */
const TRACTION = 0.06;
const WALK = 1.6;

/** Frames each side is frozen by the hit, and Marth held in his shield, and his first speed back. */
export function shieldHold(tr: PsTry, meet: PsMeet): { freeze: number; stun: number; push: number } {
  if (tr.mode !== "swing") return { freeze: LASER_SHIELD.freeze, stun: LASER_SHIELD.stun, push: meet.frame <= 4 ? LASER_SHIELD.hard : LASER_SHIELD.push };
  const { freeze, stun, push } = SWINGS[tr.who];
  return { freeze, stun, push: meet.kind === "power" ? 2 : push };
}

/** The frames a press counts on: the first and the last. */
export function pressWindow(tr: PsTry): [number, number] {
  return [tr.lead - PS_WINDOW[tr.mode] + 1, tr.mode === "swing" ? SWINGS[tr.who].body : tr.lead];
}

/** Plays a try up to frame `until`: what the hit met (null: not yet) and Marth then. */
export function playTry(tr: PsTry, holds: readonly PsHold[], until: number): { meet: PsMeet | null; marth: PsMarth } {
  // The frame it touches a shield, and Marth himself.
  const body = tr.mode === "swing" ? SWINGS[tr.who].body : tr.lead;
  // Falco's laser gets Marth a frame later while he's dropping his shield, which has him lean away (from a low one, he doesn't in
  // time), or crouched behind a shield too small to stop it.
  const falco = tr.mode === "laser" ? tr.hop : null;
  const leans = (n: number) => (falco && falco.y > 6 && (falco.y > 11 || n < 12) ? 1 : 0);
  const over = (left: number) => falco !== null && falco.y - LASER_RADIUS > BUBBLE_Y + shieldRadius(left);
  let meet: PsMeet | null = null;
  let act: PsMarth["act"] = "stand";
  let since = 0;
  let came = 0;
  let upFor = 0; // frames of shield so far, the ones held in it by a hit left out
  let speed = 0;
  let slid = 0;
  let health = FULL_SHIELD;
  let next = 0; // the first press not yet used
  let held: PsHold | null = null;
  for (let f = Math.min(0, holds[0]?.down ?? 0); f <= until; f++) {
    const down = held !== null && (held.up === null || f < held.up);
    let wears = act === "shield" && f > came;
    if (act === "shield" && upFor >= MIN_UP && !down) [act, since] = ["drop", f];
    else if (act === "drop" && f - since >= DROP) [act, since] = ["stand", f];
    else if (act === "hit" && tr.mode === "laser" && f - since >= FLINCH) [act, since] = ["stand", f];
    else if (act === "stun" && meet && f >= meet.at + shieldHold(tr, meet).stun) {
      // Letting go while he's held in it is only noticed after.
      const gone: boolean = held !== null && held.up !== null && held.up <= meet.at;
      [act, since] = [gone ? "drop" : "shield", f];
    }
    while (next < holds.length && holds[next].down <= f) {
      const h = holds[next++];
      // A press in the middle of anything else raises nothing: Melee keeps no early presses. But the button is the
      // button: it still holds a shield that's up.
      if (h.down === f && (act === "stand" || (act === "drop" && f - since >= NO_SHIELD))) {
        [act, since, came, upFor, held] = ["shield", f, f, 0, h];
      } else if (act === "shield" || act === "stun") held = h;
    }
    if (act === "shield") upFor++;
    if (f === came) wears = false;
    if (wears) health = Math.max(0, health - WEAR);
    if (act !== "shield" && act !== "stun") health = Math.min(FULL_SHIELD, health + MEND);
    if (!meet) {
      const frame = f - came + 1;
      if (act === "shield" ? f >= tr.lead + (over(health) ? 1 : 0) : f >= body + (act === "drop" ? leans(f - since) : 0)) {
        const kind: PsMeet["kind"] = act !== "shield" || over(health) ? "hit" : frame <= PS_WINDOW[tr.mode] ? (tr.mode === "swing" ? "power" : "reflect") : "block";
        meet = { kind, at: f, frame: act === "shield" ? frame : 0, press: act === "shield" && kind !== "hit" ? came : null, ...(act === "shield" && kind === "hit" ? { over: true } : {}) };
        // Fox's laser doesn't make him flinch: he can do as he likes.
        if (kind === "hit" && tr.mode !== "fox") [act, since] = ["hit", f];
        else if (kind === "block" || kind === "power") {
          [act, since] = ["stun", f];
          upFor--;
          speed = shieldHold(tr, meet).push;
          if (kind === "block") health = Math.max(0, health - BLOCK_COST[tr.mode === "swing" ? tr.who : "laser"]);
        }
      }
    } else if (speed > 0 && f >= meet.at + shieldHold(tr, meet).freeze) {
      speed = Math.max(0, speed - (speed > WALK ? 2 : 1) * TRACTION);
      slid += speed;
    }
  }
  return { meet, marth: { act, n: until - since, slid, age: until - came, health } };
}

export type PsVerdict =
  /** The hit met the shield on its frame `frame` (1 is the press itself). */
  | { kind: "in"; frame: number }
  /** The shield came up `by` frames too soon: an ordinary block. */
  | { kind: "early"; by: number }
  /** It came up `by` frames too soon and was dropped again, or couldn't come back yet: hit. */
  | { kind: "dropped"; by: number }
  /** Held so long that the shield was small: the laser went over it and hit. */
  | { kind: "over"; by: number }
  /** Pressed `by` frames too late. */
  | { kind: "late"; by: number }
  | { kind: "missed" };

/** How a try went, once the hit has met Marth, and the press that decided it (its frame). */
export function judgeTry(tr: PsTry, holds: readonly PsHold[], meet: PsMeet): { verdict: PsVerdict; press: number | null } {
  const [first, last] = pressWindow(tr);
  if (meet.press !== null) {
    const verdict: PsVerdict = meet.kind === "block" ? { kind: "early", by: Math.max(1, first - meet.press) } : { kind: "in", frame: meet.frame };
    return { verdict, press: meet.press };
  }
  const before = holds.findLast((h) => h.down <= last);
  if (before) return { verdict: { kind: meet.over ? "over" : "dropped", by: Math.max(1, first - before.down) }, press: before.down };
  const after = holds.find((h) => h.down > last);
  return after ? { verdict: { kind: "late", by: after.down - last }, press: after.down } : { verdict: { kind: "missed" }, press: null };
}

/** The attacker's slide back off a shield, `n` frames after the freeze. */
export function pushedBack(who: Swinger, n: number): number {
  const { back, slow } = SWINGS[who];
  let gone = 0;
  for (let k = 0, v = back; k < n && v > 0; k++, v -= slow) gone += v;
  return gone;
}
