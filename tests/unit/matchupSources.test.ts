import { describe, expect, it } from "vitest";
import { charactersNamed, matchupSourceCount, matchupSources, withBuiltInCounts } from "@/lib/matchupSources";

describe("charactersNamed", () => {
  it("reads full names before parts of them", () => {
    expect([...charactersNamed("melee", "Young Link edgeguards")]).toEqual(["young-link"]);
    expect([...charactersNamed("melee", "Dr. Mario vs Mario")].sort()).toEqual(["dr-mario", "mario"]);
    expect([...charactersNamed("melee", "Captain Falcon Vs. Sheik")].sort()).toEqual(["captain-falcon", "sheik"]);
    expect([...charactersNamed("melee", "How to beat Puff")]).toEqual(["jigglypuff"]);
  });
  it("finds nothing in plain words", () => {
    expect(charactersNamed("melee", "Wavedash out of shield").size).toBe(0);
  });
});

describe("matchupSources", () => {
  it("finds a pair's own guide, from the right side", () => {
    const s = matchupSources("melee", "fox", "marth");
    expect(s.guides.map((v) => v.id)).toContain("sw3QDi1_ehI");
    expect(matchupSources("melee", "marth", "fox").otherSide.map((v) => v.id)).toContain("sw3QDi1_ehI");
  });
  it("finds chaingrab parts and library links that name the other character", () => {
    const s = matchupSources("melee", "marth", "jigglypuff");
    expect(s.moments.some((m) => m.label === "Marth Vs. Jigglypuff")).toBe(true);
    expect(s.links.some((l) => l.link.title.includes("Jigglypuff"))).toBe(true);
    expect(s.beating.every((v) => v.characters.includes("jigglypuff") || v.against?.includes("jigglypuff"))).toBe(true);
  });
  it("never lists a whole video twice", () => {
    const s = matchupSources("melee", "fox", "marth");
    const ids = [...s.guides, ...s.otherSide, ...s.beating].map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("adds built-in counts for Melee only, leaving the database's", () => {
    const counts = withBuiltInCounts("melee", "marth", new Map([["fox", 2]]), ["fox", "jigglypuff", "marth"]);
    expect(counts.get("fox")).toBe(2 + matchupSourceCount(matchupSources("melee", "marth", "fox")));
    expect(counts.get("jigglypuff")).toBeGreaterThan(0);
    expect(counts.has("marth")).toBe(false);
    const ult = new Map([["mario", 1]]);
    expect(withBuiltInCounts("ultimate", "cloud", ult, ["mario"])).toBe(ult);
  });
});
