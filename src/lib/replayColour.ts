// Which of Melee's colour animations a fighter shows on each frame of a replay (round 1195, Matthew: "we need visual
// representation for states like invulnerability, invincibility, etc."). The colours themselves are the game's own
// scripts, run frame by frame by tools/melee-disc/build-colour-anims.mjs into colourAnims.data.ts. Which one plays
// follows the game's code (doldecomp/melee ft/ftcolanimlist.c, ft/ftcoll.c, ft/fighter.c), worked out from what a
// replay records each frame: the action state, how far into it, and the hurtbox state (Slippi's
// hurtboxCollisionState: 0 hittable, 1 invincible, 2 intangible; whichever of the move's own setting and a timed spell
// is stronger). A fighter has two slots, and the first one wins while it holds anything (ftCo_800C0658):
// - First slot, 9: a timed spell (ftColl_8007B760 / 8007B7A4) starting as they leave the respawn platform, take hold
//   of the ledge (CliffWait), throw, wall tech, or bounce off a wall or ceiling; it lasts while they can't be hit, up
//   to the spell's length. A spell begun again restarts the colour.
// - First slot, 2 or 3: the move's own script made them intangible or invincible (ftColl_8007B62C): a roll, dodge,
//   getup, ledge getup... These outrank 9 (priority 30 against 11), and when they end the spell's 9 starts again from
//   its first frame. A state change while the script's setting is on clears it first (fighter.c, so a new move that
//   sets it again starts its colour again). Read from the replay: during a spell that gives the same level the
//   move's own setting can't be seen, so the spell's colour stays.
// - Second slot, 10: on the respawn platform (Rebirth, RebirthWait); 120: a tech in place, on a wall or a ceiling.
//   A state change clears the second slot unless the game says to keep it (Rebirth to RebirthWait does).
// Not read: an item's invincibility (the Starman), which tournament replays don't have.
import { COLOUR_ANIMS, SPELLS } from "./colourAnims.data";
import type { Track } from "./replayWatch";

/** What the colour logic reads of a track. */
export type ColourTrack = Pick<Track, "present" | "state" | "counter" | "hurt">;
/** Per frame: the colour animation playing (0 for none) and how many frames since it started. */
export type ColourFrames = { anim: Uint8Array; age: Uint16Array };

const REBIRTH = new Set([12, 13]); // Rebirth, RebirthWait
const CLIFF_WAIT = 253;
const THROWS = new Set([219, 220, 221, 222]); // ThrowF, ThrowB, ThrowHi, ThrowLw
const PASSIVE_WALL = 202;
const BOUNCES = new Set([247, 248, 335]); // FlyReflectWall, FlyReflectCeil, DownReflect
const TECH_FLASH = new Set([199, 202, 204]); // Passive, PassiveWall, PassiveCeil

/** The timed spell a fighter starts on entering `state` from `prev` (frames and level), or null. */
function spellOn(prev: number, state: number): { frames: number; level: number } | null {
  if (REBIRTH.has(prev) && !REBIRTH.has(state)) return { frames: SPELLS.respawn, level: 1 };
  if (state === prev) return null;
  if (state === CLIFF_WAIT) return { frames: SPELLS.ledge, level: 2 };
  if (THROWS.has(state)) return { frames: SPELLS.throw, level: 1 };
  if (state === PASSIVE_WALL) return { frames: SPELLS.wallTech, level: 2 };
  if (BOUNCES.has(state)) return { frames: SPELLS.bounce, level: 2 };
  return null;
}

/** Each frame's colour animation for one track. */
export function colourFrames(tr: ColourTrack): ColourFrames {
  const n = tr.state.length;
  const anim = new Uint8Array(n);
  const age = new Uint16Array(n);
  let spellEnd = -1; // the last frame of the timed spell, -1 for none
  let spellLevel = 0;
  let script = 0; // what the move's own script has set (0, 1 or 2) as far as the replay shows
  let first: { id: number; start: number } | null = null;
  let second: { id: number; start: number } | null = null;
  for (let i = 0; i < n; i++) {
    if (!tr.present[i]) {
      spellEnd = -1;
      script = 0;
      first = second = null;
      continue;
    }
    const st = tr.state[i];
    const h = tr.hurt[i];
    const was = i > 0 && tr.present[i - 1];
    const prev = was ? tr.state[i - 1] : -1;
    const changed = !was || prev !== st || tr.counter[i] < tr.counter[i - 1];

    // The second slot: cleared by a state change, except Rebirth to RebirthWait.
    if (changed && second && !(REBIRTH.has(prev) && REBIRTH.has(st))) second = null;
    if (REBIRTH.has(st) && !REBIRTH.has(prev)) second = { id: 10, start: i };
    else if (TECH_FLASH.has(st) && prev !== st) second = { id: 120, start: i };

    // The timed spell.
    const on = h ? spellOn(prev, st) : null;
    let restart = false;
    if (on) {
      spellEnd = Math.max(spellEnd, i + on.frames - 1);
      spellLevel = on.level;
      restart = true;
    }
    if (h === 0 || i > spellEnd) spellEnd = -1; // a spell can't run while they can be hit
    const spell = spellEnd >= i;

    // The move's own setting, as far as it shows past the spell.
    const now = spell ? (h > spellLevel ? h : 0) : h;
    if (now !== script || (changed && script !== 0)) {
      if (now) first = { id: now === 2 ? 2 : 3, start: i };
      else if (first && first.id !== 9) first = null; // its colour ends (and a running spell's starts again below)
      script = now;
    }
    if (spell && (restart || !first)) {
      if (!first || first.id === 9) first = { id: 9, start: i };
    }
    if (!spell && first?.id === 9) first = null;

    // What shows: the first slot while it holds something, else the second while its animation lasts.
    let pick = first;
    if (!pick && second) {
      const a = COLOUR_ANIMS[second.id];
      if (a.loop || i - second.start < a.frames.length) pick = second;
      else second = null;
    }
    if (pick) {
      anim[i] = pick.id;
      age[i] = Math.min(65535, i - pick.start);
    }
  }
  return { anim, age };
}

const cache = new WeakMap<ColourTrack, ColourFrames>();
/** The colour laid over a fighter on a frame ([r, g, b, strength 0-255]), or null for none. */
export function fighterColour(tr: ColourTrack, frame: number): readonly [number, number, number, number] | null {
  let got = cache.get(tr);
  if (!got) {
    got = colourFrames(tr);
    cache.set(tr, got);
  }
  return colourAt(got.anim[frame] ?? 0, got.age[frame] ?? 0);
}

/** A colour animation's colour `age` frames after it started, or null for none. */
export function colourAt(id: number, age: number): readonly [number, number, number, number] | null {
  const a = id ? COLOUR_ANIMS[id] : undefined;
  if (!a || !a.frames.length) return null;
  if (!a.loop && age >= a.frames.length) return null;
  const c = a.frames[age % a.frames.length];
  return c && c[3] > 0 ? c : null;
}

/** The light a color animation shines on them `age` frames after it started, or null for none. */
export function lightAt(id: number, age: number): readonly [number, number, number, number] | null {
  const c = COLOUR_ANIMS[id]?.lights?.[age];
  return c && c[3] > 0 ? c : null;
}
