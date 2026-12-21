import { describe, expect, it } from "vitest";
import { nameMatches, startggNameTerm, tournamentHits, tournamentOver, tournamentWords } from "@/lib/tournamentSearch";

const CASHBOX = "The Cashbox #52: P+ Rollback Edition";

describe("tournamentWords", () => {
  it("makes plain lower-case words, keeping the + of P+", () => {
    expect(tournamentWords(CASHBOX)).toEqual(["the", "cashbox", "52", "p+", "rollback", "edition"]);
  });
  it("drops accents and punctuation", () => {
    expect(tournamentWords("  Smash  Azteca: Edición—2 ")).toEqual(["smash", "azteca", "edicion", "2"]);
  });
});

describe("startggNameTerm", () => {
  it("asks start.gg for the telling word, however the name was typed", () => {
    for (const q of ["cashbox", "Cashbox 52", "the cashbox #52", "THE CASHBOX"]) expect(startggNameTerm(q)).toBe("cashbox");
  });
  it("skips numbers, short words and words most tournaments have", () => {
    expect(startggNameTerm("p+ rollback")).toBe("rollback");
    expect(startggNameTerm("smash weekly 12")).toBe("weekly");
    expect(startggNameTerm("the online genesis")).toBe("genesis");
  });
  it("has nothing to ask for a number or two letters", () => {
    expect(startggNameTerm("52")).toBeNull();
    expect(startggNameTerm("p+")).toBeNull();
    expect(startggNameTerm("  ")).toBeNull();
  });
});

describe("nameMatches", () => {
  it("wants every word typed to be in the name", () => {
    expect(nameMatches(CASHBOX, "cashbox")).toBe(true);
    expect(nameMatches(CASHBOX, "cashbox 52")).toBe(true);
    expect(nameMatches(CASHBOX, "the cashbox #52")).toBe(true);
    expect(nameMatches(CASHBOX, "p+ rollback")).toBe(true);
    expect(nameMatches(CASHBOX, "cash roll")).toBe(true);
    expect(nameMatches(CASHBOX, "cashbox 51")).toBe(false);
    expect(nameMatches("DePauw Smash #52", "cashbox 52")).toBe(false);
  });
  it("matches a number whole, not as part of another", () => {
    expect(nameMatches(CASHBOX, "cashbox 5")).toBe(false);
    expect(nameMatches("The Cashbox #5", "cashbox 5")).toBe(true);
  });
  it("matches nothing for an empty search", () => {
    expect(nameMatches(CASHBOX, " # ")).toBe(false);
  });
});

describe("tournamentHits", () => {
  const now = 1_000_000;
  const t = (slug: string, name: string, startAt: number, endAt: number | null = null) => ({ slug, name, startAt, endAt });
  const past51 = t("the-cashbox-51", "The Cashbox #51", now - 7 * 86400, now - 7 * 86400 + 3600);
  const past50 = t("the-cashbox-50", "The Cashbox #50: Global Edition", now - 14 * 86400);
  const next = t("the-cashbox-53", "The Cashbox #53", now + 6 * 86400);
  const running = t("the-cashbox-52", CASHBOX, now - 3600, now + 3600);
  const other = t("losers-run", "The Losers Run #205", now + 86400);

  it("puts running and coming ones first, then finished ones newest first", () => {
    expect(tournamentHits("cashbox", [[past50, next, past51, other, running]], now, 10).map((x) => x.slug)).toEqual([
      "the-cashbox-52",
      "the-cashbox-53",
      "the-cashbox-51",
      "the-cashbox-50",
    ]);
  });
  it("lists a tournament once when both lists have it, and stops at the limit", () => {
    expect(tournamentHits("cashbox", [[running, past51], [running, next]], now, 2).map((x) => x.slug)).toEqual(["the-cashbox-52", "the-cashbox-53"]);
  });
  it("narrows by the other words typed", () => {
    expect(tournamentHits("cashbox 51", [[past50, next, past51, running]], now, 10)).toEqual([past51]);
  });
  it("counts a tournament with no end time as over a day after it started", () => {
    expect(tournamentOver(t("a", "A", now - 86399), now)).toBe(false);
    expect(tournamentOver(t("a", "A", now - 86400), now)).toBe(true);
  });
});

describe("answerMemory", () => {
  it("gives back the last answer for a word, until it is a day old", async () => {
    const { answerMemory } = await import("@/lib/tournamentSearch");
    const m = answerMemory<string[]>();
    expect(m.recall("cashbox", 0)).toBeNull();
    m.remember("cashbox", ["#51"], 1_000);
    m.remember("cashbox", ["#52"], 2_000);
    expect(m.recall("cashbox", 3_000)).toEqual(["#52"]);
    expect(m.recall("cashbox", 2_000 + 24 * 3600_000 - 1)).toEqual(["#52"]);
    expect(m.recall("cashbox", 2_000 + 24 * 3600_000)).toBeNull();
  });
  it("forgets the word asked longest ago when full", async () => {
    const { answerMemory } = await import("@/lib/tournamentSearch");
    const m = answerMemory<number>(2);
    m.remember("a", 1, 0);
    m.remember("b", 2, 0);
    m.remember("a", 3, 0); // asked again: "b" is now the oldest
    m.remember("c", 4, 0);
    expect([m.recall("a", 1), m.recall("b", 1), m.recall("c", 1)]).toEqual([3, null, 4]);
  });
});
