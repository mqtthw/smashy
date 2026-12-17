// The Ultimate tech trainers' rules (round 1385; the numbers are in tech.data.ts, from the game's files). A fighter in
// tumble falls to the floor. The tech trainer: a shield press within the window before landing (or on the landing
// frame) techs; earlier, or none by then, and the fighter bounces. Read the tech: the fighter techs in place, rolls
// either way or misses, and you name which as fast as you can.
import { TECH_CAST, TECH_WINDOW, type TechWho } from "./tech.data";

export const TECH_ROUND = 10;
export type { TechWho };

/** The frame `ms` after something began (1: its first frame), at 60 a second. */
export const frameAt = (ms: number) => Math.floor((ms * 60) / 1000) + 1;

export type TechResult = "tech" | "early" | "none";
/** A press on frame `press` of the fall (null: none before landing) against landing on frame `land`. `gap`: how many
 *  frames before landing it came (0: on the landing frame). */
export function judgeTech(land: number, press: number | null): { result: TechResult; gap: number | null } {
  if (press === null || press > land) return { result: "none", gap: null };
  const gap = land - press;
  return { result: gap < TECH_WINDOW ? "tech" : "early", gap };
}

/** How a fighter comes off the floor: in place, rolling left or right on the screen, or a missed tech (the bounce). */
export type TechWay = "in" | "left" | "right" | "miss";
export const TECH_WAYS: TechWay[] = ["in", "left", "right", "miss"];
/** The animation for a way, by which way the fighter faces (`flip`: facing left). */
export const wayState = (way: TechWay, flip: boolean) =>
  way === "in" ? "Tech" : way === "miss" ? "Bounce" : (way === "right") !== flip ? "TechF" : "TechB";

/** One fall: who, which way they face, the frame they land on (not countable: 40 to 79), and (read the tech) how they
 *  come off the floor. Never the same fighter twice in a row. */
export type TechFall = { who: TechWho; flip: boolean; land: number; way: TechWay };
export function nextFall(random: () => number, last?: TechFall): TechFall {
  const cast = (Object.keys(TECH_CAST) as TechWho[]).filter((w) => w !== last?.who);
  return {
    who: cast[Math.floor(random() * cast.length)],
    flip: random() < 0.5,
    land: 40 + Math.floor(random() * 40),
    way: TECH_WAYS[Math.floor(random() * TECH_WAYS.length)],
  };
}
