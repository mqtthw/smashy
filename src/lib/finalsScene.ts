// Guess the major's picture (round 1176, Matthew: "The daily games need visuals or footage of the featured
// player/major grand finals playing, the games are too dry right now"): the day's major's grand finals, shown before
// the answer without giving the tournament away.
//
// - Melee: the two finalists' characters face each other on Final Destination, drawn by the replay player from the
//   game's own animations (standing, then each taunts in turn). It is a scene built here, not footage, and the page
//   says so. Where Lunar Melee has the grand finals' replay (lunarFinals.data.ts), the last moments of the real set
//   play instead.
// - Other games: the finalists' stock icons (the page draws them; no game art has been read for them yet).
//
// Pure: which set decided the major, and the scene as the replay player's own kind of data (lib/replayWatch.ts).
import { MELEE_CHARACTERS } from "./lunarCombos";
import { LUNAR_FINALS } from "./lunarFinals.data";
import { REPLAY_CHARACTERS } from "./replayFigures";
import type { Track, Watch } from "./replayWatch";

/** A grand finalist as the page shows them: tag, the characters they played most (start.gg's names), and those characters' icons. */
export type FinalsSide = { name: string; characters: string[]; icons: string[] };

type FinalRow = { set_id: string; major_slug: string; game: string; round: string | null; p1_name: string; p2_name: string };
const tag = (name: string) => name.split(" | ").at(-1)!.trim().toLowerCase();

/**
 * The set that decided a major: its grand final, or the bracket reset when there was one. A major with several
 * brackets has several; the one between the main bracket's top two is taken, and none when that can't be told.
 */
export function decidingFinal<S extends FinalRow>(sets: S[], major: { slug: string; game: string; top8: string[] }): S | null {
  const top = new Set(major.top8.slice(0, 2).map((n) => n.trim().toLowerCase()));
  const finals = sets.filter((s) => s.major_slug === major.slug && s.game === major.game && /^grand final/i.test(s.round ?? "") && top.has(tag(s.p1_name)) && top.has(tag(s.p2_name)) && tag(s.p1_name) !== tag(s.p2_name));
  const resets = finals.filter((s) => /reset/i.test(s.round ?? ""));
  const pick = resets.length ? resets : finals;
  return pick.length === 1 ? pick[0] : null;
}

/** The replay of the last game of a deciding set, when Lunar Melee has at least three of its games (so it is the whole set's end, not a part). */
export function finalsReplay(majorSlug: string, setId: string, finals = LUNAR_FINALS): string | null {
  const f = (finals[majorSlug] ?? []).find((x) => x.set === `sgg-${setId}`);
  return f && f.games >= 3 ? f.replay : null;
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const FILE: Record<string, string> = { iceclimbers: "popo", mrgamewatch: "gameandwatch" };
/** A Melee character's numbers from its name: Slippi's (the HUD's icon) and the game's own (its animations). Null for a name Melee doesn't have. */
export function meleeIds(name: string): { external: number; internal: number } | null {
  const external = MELEE_CHARACTERS.findIndex((c) => plain(c) === plain(name));
  if (external < 0) return null;
  const file = FILE[plain(name)] ?? plain(name);
  const internal = REPLAY_CHARACTERS.findIndex((c) => plain(c) === file);
  return internal < 0 ? null : { external, internal };
}

/** The game's action states used: standing, and the taunt facing right and left. */
const WAIT = 14;
const TAUNT_R = 264;
const TAUNT_L = 265;
export const tauntState = (facing: number) => (facing > 0 ? TAUNT_R : TAUNT_L);
/** How long each side's standing loop and taunt are, in frames (from the game's animations, once they're loaded). */
export type SceneLengths = { wait: number; taunt: number };
/** Frames both stand before the first taunt and after each one. */
const REST = 70;
const NANA = 11;

/**
 * The face-off: two Melee characters standing on Final Destination, each taunting in turn, on a loop. Without lengths
 * (the animations not loaded yet) they hold their first standing frame. Null when either isn't a Melee character.
 */
export function faceOffWatch(sides: { name: string; character: string }[], lengths?: SceneLengths[]): Watch | null {
  if (sides.length !== 2) return null;
  const ids = sides.map((s) => meleeIds(s.character));
  if (!ids[0] || !ids[1]) return null;
  const taunt = [0, 1].map((i) => Math.max(0, Math.min(240, lengths?.[i]?.taunt ?? 0)));
  // When each side's taunt starts and ends.
  const start = [REST, REST + taunt[0] + REST];
  const frames = lengths ? start[1] + taunt[1] + REST : 60;
  const tracks: Track[] = [];
  sides.forEach((side, i) => {
    const facing = i === 0 ? 1 : -1;
    const make = (kind: number, x: number, follower: boolean): Track => {
      const t: Track = {
        port: i + 1, name: side.name, code: null, follower, team: null, character: ids[i]!.external, costume: 0,
        kind: new Uint8Array(frames).fill(kind), x: new Float32Array(frames).fill(x), y: new Float32Array(frames), facing: new Int8Array(frames).fill(facing),
        state: new Uint16Array(frames).fill(WAIT), counter: new Float32Array(frames), percent: new Float32Array(frames), stocks: new Uint8Array(frames).fill(4),
        shield: new Float32Array(frames).fill(60), present: new Uint8Array(frames).fill(1), jx: new Int8Array(frames), jy: new Int8Array(frames), cx: new Int8Array(frames), cy: new Int8Array(frames),
        trig: new Uint8Array(frames), btn: new Uint16Array(frames), hitlag: new Uint8Array(frames), hurt: new Uint8Array(frames), lc: new Uint8Array(frames), launch: new Float32Array(frames),
      };
      const wait = Math.max(1, lengths?.[i]?.wait ?? 1);
      for (let f = 0; f < frames; f++) {
        const into = f - start[i];
        if (taunt[i] && into >= 0 && into < taunt[i]) {
          t.state[f] = tauntState(facing);
          t.counter[f] = into;
        } else {
          t.counter[f] = (into >= taunt[i] ? into - taunt[i] : f) % wait;
        }
      }
      return t;
    };
    tracks.push(make(ids[i]!.internal, -22 * facing, false));
    // The Ice Climbers are two: Nana stands behind Popo.
    if (REPLAY_CHARACTERS[ids[i]!.internal] === "popo") tracks.push(make(NANA, -34 * facing, true));
  });
  return { stageId: 32, stage: "fd", stageName: "Final Destination", firstFrame: 0, frames, tracks, items: Array.from({ length: frames }, () => []), clockStart: null, events: [] };
}
