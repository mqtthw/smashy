import { describe, expect, it } from "vitest";
import { findCharacters } from "@/lib/characterFind";
import { byLetter, termMatch } from "@/lib/glossarySearch";

describe("finding a character by typing (round 1625)", () => {
  const keys = (game: "melee" | "ultimate", q: string) => findCharacters(game, q).map((c) => c.key);
  it("finds part of a name, the ones starting with it first", () => {
    expect(keys("melee", "fal")).toEqual(["falco", "captain-falcon"]);
  });
  it("knows nicknames, accents and punctuation", () => {
    expect(keys("melee", "puff")[0]).toBe("jigglypuff");
    expect(keys("ultimate", "Pokémon")).toContain("pokemon-trainer");
    expect(keys("melee", "dr mario")).toEqual(["dr-mario"]);
  });
  it("finds nothing for nothing", () => {
    expect(keys("melee", "  ")).toEqual([]);
    expect(keys("melee", "zzz")).toEqual([]);
  });
});

describe("the glossary's search and A–Z", () => {
  const terms = [
    { name: "Wavedash", find: "Wavedash wavedash Slide along the ground." },
    { name: "L-cancel", find: "L-cancel lcancel Halve landing lag." },
    { name: "3-stock", find: "3-stock Win with three left." },
  ];
  it("ignores spaces and dashes, and tells a name from a mention", () => {
    expect(termMatch(terms[0], "wave dash")).toBe(2);
    expect(termMatch(terms[1], "l cancel")).toBe(2);
    expect(termMatch(terms[1], "landing")).toBe(1);
    expect(termMatch(terms[1], "shield")).toBe(0);
  });
  it("groups by letter, everything else last", () => {
    expect(byLetter(terms).map((g) => g.letter)).toEqual(["L", "W", "#"]);
  });
});
