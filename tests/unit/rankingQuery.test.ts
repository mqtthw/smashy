// What a Rankings address asks for, one character's players, and the list month by month (round 1693).
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => ({}) }));

const { charactersIn, monthName, onlyCharacter, rankHref, rankPictureHref, readRankQuery } = await import("@/lib/rankingQuery");
const { keptPlayers, mainsAt, pastList, placesByMonth, rateSets, ratingList } = await import("@/lib/majorRatings");

const read = (o: Record<string, string>) => readRankQuery((k) => o[k]);
const DAY = 86400_000;

describe("a Rankings address", () => {
  it("falls back to Melee points and drops what it doesn't know", () => {
    expect(read({})).toEqual({ game: "melee", view: "points", char: null, asOf: null });
    expect(read({ game: "brawl", view: "x", char: "nobody" })).toEqual({ game: "melee", view: "points", char: null, asOf: null });
    // A character of another game, and a month that can't be.
    expect(read({ game: "melee", view: "rating", char: "joker", asof: "2023-13" })).toMatchObject({ char: null, asOf: null });
  });
  it("keeps a past month for ratings only", () => {
    expect(read({ game: "ultimate", view: "rating", char: "joker", asof: "2023-12" })).toEqual({ game: "ultimate", view: "rating", char: "joker", asOf: "2023-12" });
    expect(read({ game: "ultimate", asof: "2023-12" }).asOf).toBeNull();
  });
  it("reads back what it writes", () => {
    const q = { game: "melee", view: "rating", char: "fox", asOf: "2019-07" } as const;
    expect(readRankQuery((k) => new URL(rankHref(q), "https://x.y").searchParams.get(k))).toEqual(q);
    expect(rankPictureHref(q, "ja")).toBe("/rankings/picture.png?game=melee&view=rating&char=fox&asof=2019-07&lang=ja");
    expect(rankPictureHref({ game: "melee" }, "en")).toBe("/rankings/picture.png?game=melee");
  });
  it("names months", () => {
    expect(monthName("2023-12", "en")).toBe("December 2023");
    expect(monthName("2023-01", "ja")).toBe("2023年1月");
  });
});

describe("one character's players", () => {
  const rows = [{ rank: 1, c: ["fox"] }, { rank: 2, c: ["marth"] }, { rank: 3, c: ["marth", "fox"] }, { rank: 3, c: ["fox"] }, { rank: 5, c: undefined }, { rank: 6, c: ["fox"] }];
  it("are numbered among themselves, ties kept", () => {
    expect(onlyCharacter(rows, (r) => r.c, "fox").map((r) => [r.rank, r.overall])).toEqual([[1, 1], [2, 3], [2, 3], [4, 6]]);
    expect(onlyCharacter(rows, (r) => r.c, null).map((r) => r.rank)).toEqual([1, 2, 3, 3, 5, 6]);
    expect(charactersIn(rows.map((r) => r.c))).toEqual(["fox", "marth"]);
  });
  it("come from who they mostly played in the two years before", () => {
    const now = Date.UTC(2026, 0, 1);
    const picks = (c: string, n: number, daysAgo = 10): [number, string][] => Array.from({ length: n }, () => [now - daysAgo * DAY, c]);
    expect(mainsAt(undefined, now)).toEqual([]);
    expect(mainsAt(picks("fox", 1), now)).toEqual([]);
    expect(mainsAt([...picks("fox", 9), ...picks("falco", 2)], now)).toEqual(["fox"]);
    expect(mainsAt([...picks("falco", 4), ...picks("fox", 8)], now)).toEqual(["fox", "falco"]);
    expect(mainsAt([...picks("marth", 50, 800), ...picks("fox", 2)], now)).toEqual(["fox"]);
    // Nothing from after the date asked about.
    expect(mainsAt([...picks("marth", 9, 5), ...picks("fox", 2, 40)], now - 20 * DAY)).toEqual(["fox"]);
  });
});

describe("the list month by month", () => {
  // Twelve players who meet every week of 2025; the lower number always wins, until "p11" wins everything from July.
  const start = Date.UTC(2025, 0, 6);
  const until = Date.UTC(2025, 11, 15);
  const sets = Array.from({ length: 48 }, (_, w) => {
    const at = start + w * 7 * DAY;
    const late = at >= Date.UTC(2025, 6, 1);
    return Array.from({ length: 12 }, (_, i) => Array.from({ length: 12 }, (_, j) => ({ i, j })).filter((x) => x.i < x.j)).flat().map(({ i, j }) => ({
      a: `p${i}`, b: `p${j}`, aName: `P${i}`, bName: `P${j}`, winner: (late && j === 11 ? 2 : 1) as 1 | 2, at, major: `m${w}`, majorName: `M${w}`, round: null, ca: "fox", cb: j === 11 ? "marth" : "fox",
    }));
  }).flat().filter((s) => s.at < until);
  const { past, players } = rateSets(sets, until);

  it("has every finished month and nothing from later", () => {
    expect(past.at(-1)!.month).toBe("2025-11");
    expect(past.map((m) => m.month)).toEqual([...new Set(past.map((m) => m.month))].sort());
    const may = past.find((m) => m.month === "2025-05")!;
    expect(may.rows[0][0]).toBe("p0");
    expect(may.rows.at(-1)![0]).toBe("p11");
    // The same list as rating only the sets of the weeks that were over by then.
    const end = Date.UTC(2025, 5, 1);
    const early = rateSets(sets.filter((s) => s.at + 7 * DAY <= end));
    expect(may.rows.map((r) => r.slice(0, 3))).toEqual(ratingList(early.players.values(), end).map((r) => [r.playerId, r.rating, r.rd]));
    expect(may.rows.at(-1)![3]).toBe("marth");
    expect(players.get("p0")!.chars).toEqual(["fox"]);
  });
  it("gives a month's rows with the change since three months before", () => {
    const list = pastList(past, "2025-10", (id) => id.toUpperCase())!;
    const climber = list.find((r) => r.playerId === "p11")!;
    expect(climber).toMatchObject({ name: "P11", chars: ["marth"] });
    expect(climber.climb).toBeGreaterThan(0);
    expect(pastList(past, "2015-01", String)).toBeNull();
    expect(pastList(past, past[0].month, String)!.every((r) => r.climb === null)).toBe(true);
  });
  it("gives each player's place by month", () => {
    const { months, places } = placesByMonth(past, ["p0", "p11", "nobody"]);
    expect(months).toEqual(past.map((m) => m.month));
    expect(places.get("p0")![months.indexOf("2025-05")]).toBe(1);
    expect(places.get("p11")![months.indexOf("2025-05")]).toBe(12);
    expect(places.get("p11")!.at(-1)).toBeLessThan(12);
    expect(places.get("nobody")!.every((x) => x === null)).toBe(true);
  });
  it("keeps only players a page can use, and stays small with ten years of it", () => {
    const one = rateSets([...sets, { ...sets[0], a: "once", b: "p5", ca: null, cb: null }], until);
    const kept = keptPlayers(one.players, one.past);
    expect(kept.map((p) => p.playerId)).not.toContain("once");
    expect(kept).toHaveLength(12);
    // Twelve years, 20,000 sets and 170 regulars: more of each than any game has now. A kept answer may be 2 MB.
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const big = Array.from({ length: 200 }, (_, w) => Array.from({ length: 100 }, (_, k) => {
      const [i, j] = [Math.floor(rnd() * 170), Math.floor(rnd() * 170)];
      const guest = k % 5 === 0 ? `9${w}${k}` : null;
      return { a: guest ?? `10${i}`, b: `10${j}`, aName: `Somebody ${i}`, bName: `Somebody ${j}`, winner: (rnd() < 0.5 ? 1 : 2) as 1 | 2, at: Date.UTC(2015, 0, 5) + w * 21 * DAY, major: `m${w}`, majorName: `M${w}`, round: null, ca: rnd() < 0.5 ? "pyra-and-mythra" : null, cb: rnd() < 0.5 ? "marth" : null };
    })).flat();
    const all = rateSets(big, Date.UTC(2026, 11, 31));
    expect(all.past.length).toBeGreaterThan(100);
    expect(JSON.stringify({ players: keptPlayers(all.players, all.past), past: all.past }).length).toBeLessThan(1_500_000);
  });
  it("isn't worked out unless asked for", () => expect(rateSets(sets.slice(0, 200)).past).toEqual([]));
});
