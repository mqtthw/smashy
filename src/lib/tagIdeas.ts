// Names for the tag step (round 1628): a tag for someone who doesn't have one, and handles worked out from a tag
// so nobody has to think one up. Shared by server and browser (pure).
import { handleProblem, suggestHandle } from "./handles";

const FIRST = ["Ledge", "Dash", "Turbo", "Lucky", "Neon", "Cosmic", "Sleepy", "Pixel", "Rapid", "Midnight", "Crispy", "Mellow", "Stormy", "Golden", "Static", "Rogue"];
const SECOND = ["Comet", "Falcon", "Meteor", "Otter", "Wizard", "Noodle", "Badger", "Spark", "Rocket", "Panda", "Bandit", "Cactus", "Tiger", "Waffle", "Goose", "Ninja"];

const pick = <T,>(list: readonly T[], random: () => number) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
const digits = (n: number, random: () => number) => Array.from({ length: n }, () => Math.floor(random() * 10)).join("");

/** A tag for someone without one: "LuckyComet". */
export const tagIdea = (random: () => number = Math.random) => pick(FIRST, random) + pick(SECOND, random);

/**
 * Handles for a tag, best first: the tag itself, then close variants, then "player" and a number (a tag in
 * Japanese or emoji has no letters a handle can use). Every one is allowed; the caller checks which is free.
 */
export function handleIdeas(tag: string, random: () => number = Math.random): string[] {
  const base = suggestHandle(tag);
  const short = base.slice(0, 16);
  const ideas = base ? [base, `${short}_`, `${short}_gg`, `${short}${digits(2, random)}`, `${short}${digits(4, random)}`] : [];
  ideas.push(`player${digits(5, random)}`, `player${digits(7, random)}`);
  return [...new Set(ideas)].filter((h) => !handleProblem(h));
}
