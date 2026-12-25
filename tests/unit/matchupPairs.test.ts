import { describe, expect, it } from "vitest";
import { contentLists, matchupKey } from "@/lib/matchupPairs";

describe("matchupKey (round 1015)", () => {
  it("is the same for either side of a matchup", () => {
    expect(matchupKey("fox", "marth")).toBe(matchupKey("marth", "fox"));
    expect(matchupKey("fox", "marth")).toBe("fox|marth");
  });
  it("tells different matchups apart", () => {
    expect(matchupKey("fox", "falco")).not.toBe(matchupKey("fox", "marth"));
  });
});

describe("contentLists (round 1657)", () => {
  const row = (game: string, character: string | null, vs: string | null = null, removed: string | null = null) => ({ game, character, vs_character: vs, removed_at: removed });
  it("lists which characters have a guide or a post, and which pairs have either", () => {
    expect(contentLists([row("melee", "fox"), row("melee", "marth", "fox")], [row("ultimate", "joker")])).toEqual({
      pairs: ["melee:fox|marth"],
      guides: ["melee:fox", "melee:marth"],
      posts: ["ultimate:joker"],
    });
  });
  it("keeps a character whose only guide was removed (the page's own read decides), but not the pair", () => {
    expect(contentLists([row("melee", "fox", "marth", "2026-12-01")], [])).toEqual({ pairs: [], guides: ["melee:fox"], posts: [] });
  });
});
