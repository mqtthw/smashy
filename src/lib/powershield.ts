// The power shield trainer (round 1663; a first one lived in rounds 951 to 955, see lib/tapDelay.ts for why it went and
// what's different now; round 1664, the real fighters and moves). Raise the shield so that the hit meets it in its
// first few frames.
//
// The game's (Melee, NTSC 1.02; the decompilation's ftCo_Guard.c and the disc's PlCo.dat, read in round 953; SmashWiki's
// Perfect shield page says the same): the shield is up on the frame of a full press. A projectile that meets it in its
// first 2 frames is reflected (these lasers keep their speed: itfoxlaser.c doesn't slow them); an attack that meets it in its first 4 frames is power shielded.
// Falco's laser leaves the Blaster 22 frames after he starts and flies 5 units a frame; Fox's, 11 and 7. The attacks
// hit on their real frames (tools/melee-disc/build-timing.mjs reads them; tests/unit/powershieldWobble.test.ts checks).
//
// Not the game's: how far away the shooter stands and the waits. One press a try, so mashing doesn't help (in the
// game, dropping the shield takes 15 frames).
//
// Pure: the next try, and how a press is judged.

export const PS_ROUND = 10;
export type PsMode = "laser" | "swing";
/** The shield frames that count: a projectile's 2, an attack's 4. */
export const PS_WINDOW: Record<PsMode, number> = { laser: 2, swing: 4 };
/** `out`: frames from the move's start to the shot; `speed`: units a frame; `travel`: the fewest and most frames it flies. */
export const SHOOTERS = {
  falco: { out: 22, speed: 5, travel: [8, 13] },
  fox: { out: 11, speed: 7, travel: [6, 9] },
} as const;
export type Shooter = keyof typeof SHOOTERS;
/** The slow, strong attacks: the animation, and the first frame it hits. */
export const SWINGS = {
  "captain-falcon": { state: "SpecialN", hit: 52 },
  bowser: { state: "AttackS4", hit: 29 },
  "donkey-kong": { state: "AttackS4S", hit: 22 },
  ganondorf: { state: "AttackS4S", hit: 20 },
} as const;
export type Swinger = keyof typeof SWINGS;
/** How long before the attacker starts (ms): random, so it can't be counted. */
export const PS_WAIT_MIN = 700;
export const PS_WAIT_MAX = 2200;
export const FRAME_MS = 1000 / 60;

/** One try. `lead`: whole frames from the move's start to its meeting the shield; `travel`: how many of them a shot flies. */
export type PsTry = { wait: number; lead: number } & ({ mode: "laser"; who: Shooter; travel: number } | { mode: "swing"; who: Swinger });

export function nextTry(mode: PsMode, random: () => number): PsTry {
  const wait = Math.round(PS_WAIT_MIN + random() * (PS_WAIT_MAX - PS_WAIT_MIN));
  if (mode === "swing") {
    const all = Object.keys(SWINGS) as Swinger[];
    const who = all[Math.min(all.length - 1, Math.floor(random() * all.length))];
    return { mode, who, wait, lead: SWINGS[who].hit - 1 };
  }
  const who: Shooter = random() < 0.5 ? "falco" : "fox";
  const { out, travel: [least, most] } = SHOOTERS[who];
  const travel = Math.min(most, least + Math.floor(random() * (most - least + 1)));
  return { mode, who, wait, travel, lead: out + travel };
}

export type PsVerdict =
  /** The hit met the shield on its frame `frame` (1 is the press itself). */
  | { kind: "in"; frame: number }
  /** The shield was up `by` frames too long: an ordinary block. */
  | { kind: "early"; by: number }
  /** Pressed `by` frames after the hit. */
  | { kind: "late"; by: number }
  | { kind: "missed" };

/**
 * How a press is judged: `hitAt` is when the hit meets the shield, `pressAt` when the press came with the player's own
 * delay already taken off (ms on one clock; null: no press).
 */
export function judgeShield(mode: PsMode, hitAt: number, pressAt: number | null): PsVerdict {
  if (pressAt === null) return { kind: "missed" };
  const before = (hitAt - pressAt) / FRAME_MS;
  if (before < 0) return { kind: "late", by: Math.max(1, Math.ceil(-before)) };
  const frame = Math.floor(before + 1e-6) + 1;
  return frame <= PS_WINDOW[mode] ? { kind: "in", frame } : { kind: "early", by: frame - PS_WINDOW[mode] };
}

/** How long a full-press shield is held in place by a hit of `damage` (ftCo_Guard.c: 1.5 x damage x 0.3 + 2; PlCo.dat), in frames. */
export const shieldStun = (damage: number) => 1.5 * damage * 0.3 + 2;
/** How fast it's pushed back at first, units a frame (a fifth of those frames, 0.6 of it off a power shield; 2 at most). */
export const shieldPush = (damage: number, power: boolean) => Math.min(2, shieldStun(damage) * 0.2 * (power ? 1 : 0.6));
