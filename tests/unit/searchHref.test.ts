import { describe, expect, it } from "vitest";
import { nameMatches } from "@/lib/nameMatch";
import { searchHref } from "@/lib/searchHref";

describe("searchHref", () => {
  it("keeps the words and the tab", () => {
    expect(searchHref({ q: " zain ", tab: "players" })).toBe("/search?q=zain&tab=players");
    expect(searchHref({ q: "zain", tab: "top" })).toBe("/search?q=zain");
    expect(searchHref({ q: "" })).toBe("/search?q=");
  });
  it("escapes what was typed and keeps a character's library", () => {
    expect(searchHref({ q: "a&b #1", scope: "melee/marth" })).toBe("/search?q=a%26b+%231&in=melee%2Fmarth");
  });
});

describe("nameMatches", () => {
  it("ignores case, accents, spaces and letter width", () => {
    expect(nameMatches("Eggdog | Cody Schwab", "codys")).toBe(true);
    expect(nameMatches("Léo", "leo")).toBe(true);
    expect(nameMatches("ＺＡＩＮ", "zain")).toBe(true);
    expect(nameMatches("Zain", "mang")).toBe(false);
  });
  it("matches everyone when nothing is typed", () => expect(nameMatches("Zain", " ")).toBe(true));
});
