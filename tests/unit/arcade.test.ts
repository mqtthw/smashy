import { describe, expect, it } from "vitest";
import { ARCADE_FIRST_DAY, DAILIES, DAILY_RUN, dayNumber, HL_STATS, HL_TOPIC_LEN, hlIsHigher, hlMajorCards, hlNext, hlStart, hlStats, hlTopic, hlValue, majorHint, majorOptions, majorPuzzlePool, matchOptions, nextDaily, pickDaily, shareSquares, type ArcadeMajor, type HlCard, type HlStat } from "@/lib/arcade";

const major = (over: Partial<ArcadeMajor>): ArcadeMajor => ({ slug: "tournament/a", name: "A", game: "melee", date: "2016-01-15T00:00:00Z", entrants: 100, top8: ["1", "2", "3", "4", "5", "6", "7", "8"], ...over });
const list = [
  major({ slug: "tournament/genesis-3", name: "Genesis 3", entrants: 1800 }),
  major({ slug: "tournament/the-big-house-6", name: "The Big House 6", date: "2016-10-07T00:00:00Z", entrants: 1500 }),
  major({ slug: "manual/apex-2009", name: "Apex", date: "2009-08-01T00:00:00Z", entrants: null }),
  major({ slug: "manual/apex-2010", name: "Apex", date: "2010-08-01T00:00:00Z", entrants: 200, top8: ["a", "b"] }),
  major({ slug: "tournament/genesis-3", name: "Genesis 3", game: "ultimate", entrants: 900 }),
];

describe("the Arcade", () => {
  it("numbers the days from the first one, by UTC day", () => {
    expect(dayNumber(ARCADE_FIRST_DAY)).toBe(1);
    expect(dayNumber(ARCADE_FIRST_DAY + 86400_000 - 1)).toBe(1);
    expect(dayNumber(ARCADE_FIRST_DAY + 86400_000)).toBe(2);
    expect(dayNumber(ARCADE_FIRST_DAY - 5)).toBe(1);
  });

  it("gives everyone the same pick on a day, and moves on the next days", () => {
    const items = Array.from({ length: 80 }, (_, i) => ({ slug: `s${i}` }));
    expect(pickDaily(items, 3)).toBe(pickDaily(items, 3));
    expect(pickDaily([], 1)).toBeNull();
    expect(pickDaily(items, 3, 1)).not.toBe(pickDaily(items, 3, 0));
  });

  // Round 1345.
  it("never repeats an answer within a run of days, and starts over when the choices run out", () => {
    const items = Array.from({ length: 80 }, (_, i) => ({ slug: `s${i}` }));
    const run = Array.from({ length: DAILY_RUN }, (_, d) => pickDaily(items, DAILY_RUN * 2 + d)!.slug);
    expect(new Set(run).size).toBe(DAILY_RUN);
    const few = items.slice(0, 7);
    const picks = Array.from({ length: 14 }, (_, d) => pickDaily(few, DAILY_RUN + d)!.slug);
    expect(new Set(picks.slice(0, 7)).size).toBe(7);
    expect(new Set(picks.slice(7)).size).toBe(7);
  });

  it("keeps the day's answer when other choices come and go", { timeout: 60_000 }, () => {
    const items = Array.from({ length: 200 }, (_, i) => ({ slug: `s${i}` }));
    let moved = 0;
    for (let day = 1; day <= 120; day++) {
      const before = pickDaily(items, day)!;
      // One new choice in the middle of the list (the old pick was a place in the list: this moved about half of them).
      const after = pickDaily([...items.slice(0, 50), { slug: `new${day}` }, ...items.slice(50)], day)!;
      if (after.slug !== before.slug) moved++;
      // A choice that isn't the answer or an earlier answer of the run going away changes nothing.
      const gone = items.find((x) => x.slug !== before.slug && !Array.from({ length: day % DAILY_RUN }, (_, k) => pickDaily(items, day - k - 1)!.slug).includes(x.slug))!;
      expect(pickDaily(items.filter((x) => x !== gone), day)!.slug).toBe(before.slug);
    }
    expect(moved).toBeLessThan(6);
  });

  it("makes each game's puzzle from its own majors with a full top 8 and a known size", () => {
    expect(majorPuzzlePool(list, "melee").map((m) => `${m.slug}|${m.game}`)).toEqual(["tournament/genesis-3|melee", "tournament/the-big-house-6|melee"]);
    expect(majorPuzzlePool(list, "ultimate").map((m) => `${m.slug}|${m.game}`)).toEqual(["tournament/genesis-3|ultimate"]);
  });

  it("offers the game's majors by name, with the year where two share a name", () => {
    expect(majorOptions(list, "melee").map((o) => o.name)).toEqual(["Apex (2009)", "Apex (2010)", "Genesis 3", "The Big House 6"]);
    expect(majorOptions(list, "ultimate")).toHaveLength(1);
  });

  it("finds choices by any typed words and leaves out earlier guesses", () => {
    const options = majorOptions(list, "melee");
    expect(matchOptions(options, "big 6", []).map((o) => o.name)).toEqual(["The Big House 6"]);
    expect(matchOptions(options, "apex", ["manual/apex-2009"]).map((o) => o.name)).toEqual(["Apex (2010)"]);
    expect(matchOptions(options, "  ", [])).toEqual([]);
  });

  it("says whether the answer was later or earlier, and bigger or smaller", () => {
    const [apex09, apex10, g3] = majorOptions(list, "melee");
    expect(majorHint(apex10, g3)).toEqual({ right: false, year: "higher", entrants: "higher" });
    expect(majorHint(g3, apex10)).toEqual({ right: false, year: "lower", entrants: "lower" });
    expect(majorHint(apex09, g3).entrants).toBeNull();
    expect(majorHint(g3, g3)).toEqual({ right: true, year: "same", entrants: "same" });
  });

  it("writes the squares to share", () => {
    expect(shareSquares([false, false, true], 5)).toBe("🟥🟥🟩 3/5");
    expect(shareSquares([false, false, false, false, false], 5)).toBe("🟥🟥🟥🟥🟥 X/5");
  });

  describe("Higher or lower (the chain)", () => {
    const player = (n: number, wins: number, top8s: number): HlCard => ({ id: `p:melee:${n}`, name: `P${n}`, game: "melee", year: null, wins, top8s });
    const major = (n: number, entrants: number): HlCard => ({ id: `m:melee:${n}`, name: `M${n}`, game: "melee", year: 2010 + n, entrants });
    const pool = [...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => player(n, n % 4, n * 3)), ...[1, 2, 3, 4, 5, 6, 7].map((n) => major(n, n * 100))];
    let i = 0;
    const rand = () => (i++ * 0.37) % 1;

    it("keeps the bigger half of each game's majors", () => {
      const cards = hlMajorCards(list);
      expect(cards.every((c) => c.entrants !== undefined && c.year !== null)).toBe(true);
      expect(cards.length).toBeLessThan(list.length); // the one without a size and the smaller ones are left out
    });

    it("plays only the topics with enough cards", () => {
      expect(hlStats(pool)).toEqual(["entrants", "wins", "top8s"]);
      expect(hlStats(pool.filter((c) => c.year === null))).toEqual(["wins", "top8s"]);
      expect(hlStart([], rand)).toBeNull();
    });

    it("never deals a tie, a repeat or a card without the topic's number", () => {
      for (let n = 0; n < 60; n++) {
        const shown = pool[n % pool.length];
        const stat: HlStat = shown.year === null ? (n % 2 ? "wins" : "top8s") : "entrants";
        const used = new Set([pool[(n + 3) % pool.length].id]);
        const next = hlNext(pool, stat, shown, used, n % 20, rand);
        if (!next) continue;
        expect(next.id).not.toBe(shown.id);
        expect(used.has(next.id)).toBe(false);
        expect(hlValue(next, stat)).toBeDefined();
        expect(hlValue(next, stat)).not.toBe(hlValue(shown, stat));
      }
    });

    it("deals closer numbers as the streak grows", () => {
      const majors = Array.from({ length: 30 }, (_, n) => major(n + 1, (n + 1) * 50));
      const shown = majors[14]; // 750
      const gap = (streak: number) => {
        let sum = 0;
        for (let n = 0; n < 40; n++) sum += Math.abs(hlValue(hlNext(majors, "entrants", shown, new Set(), streak, () => n / 40)!, "entrants")! - 750);
        return sum / 40;
      };
      expect(gap(15)).toBeLessThan(gap(0) / 2);
    });

    it("changes the topic every five right answers", () => {
      expect(hlTopic(HL_STATS, "wins", 3, rand)).toBe("wins");
      expect(hlTopic(HL_STATS, "wins", 0, rand)).toBe("wins");
      expect(hlTopic(HL_STATS, "wins", HL_TOPIC_LEN, rand)).not.toBe("wins");
      expect(hlTopic(["wins"], "wins", HL_TOPIC_LEN, rand)).toBe("wins");
    });

    it("says whether higher is right", () => {
      expect(hlIsHigher(major(1, 100), major(2, 200), "entrants")).toBe(true);
      expect(hlIsHigher(player(1, 3, 9), player(2, 1, 12), "wins")).toBe(false);
      expect(hlIsHigher(player(1, 3, 9), player(2, 1, 12), "top8s")).toBe(true);
    });
  });
});

import { carryStats, knownRange, knownText, playerKnown, shortCountry, dailyGame, dailyKeys, pickSome, playerHint, playerPuzzlePool, setsShare, DAILY_GAMES, type DailyStats, type PlayerOption } from "@/lib/arcade";

const player = (over: Partial<PlayerOption>): PlayerOption => ({ slug: "1", name: "A", wins: 0, top8s: 3, firstYear: 2015, lastYear: 2019, main: "fox", mainName: "Fox", ...over });

describe("the Arcade's player games", () => {
  it("only makes a puzzle of a player with a major win or six top 8s", () => {
    const pool = playerPuzzlePool([player({ slug: "3", top8s: 6 }), player({ slug: "2" }), player({ slug: "1", wins: 1, top8s: 1 })]);
    expect(pool.map((p) => p.slug)).toEqual(["1", "3"]);
  });

  it("has a daily puzzle for each of Melee and Ultimate, Melee when the page doesn't say", () => {
    expect(DAILY_GAMES).toEqual(["melee", "ultimate"]);
    expect(dailyGame("ultimate")).toBe("ultimate");
    expect(dailyGame("melee")).toBe("melee");
    expect(dailyGame(undefined)).toBe("melee");
    expect(dailyGame("smash4")).toBe("melee");
    expect(dailyGame(["ultimate"])).toBe("melee");
    expect(dailyKeys("major", "ultimate")).toEqual({ guesses: "arcade.major.ultimate", stats: "arcade.major.ultimate.stats" });
  });

  it("carries the old one-puzzle record over to each game, without today", () => {
    const empty: DailyStats = { last: 0, won: false, streak: 0, best: 0, played: 0, wins: 0 };
    const yesterday = addResult(addResult(empty, 4, true), 5, true);
    expect(carryStats(yesterday, 6)).toEqual(yesterday);
    // Solved today too: today is taken off, yesterday's run stays alive, and today can be played and counted.
    const today = addResult(yesterday, 6, true);
    const carried = carryStats(today, 6);
    expect(carried).toEqual({ ...yesterday, best: 3 });
    expect(addResult(carried, 6, true).streak).toBe(3);
    // Missed today: the run was already over, and today can still be played.
    const missed = carryStats(addResult(yesterday, 6, false), 6);
    expect(missed.last).toBe(5);
    expect(addResult(missed, 6, true)).toMatchObject({ last: 6, streak: 1, played: 3, wins: 3 });
  });

  it("compares a guess with the answer, and says nothing about mains it doesn't know", () => {
    const answer = player({ slug: "9", wins: 5, top8s: 20, firstYear: 2010, lastYear: 2019, main: "marth" });
    expect(playerHint(player({}), answer)).toEqual({ right: false, wins: "higher", top8s: "higher", firstYear: "lower", lastYear: "same", main: false, region: null });
    expect(playerHint(player({ main: null }), answer).main).toBeNull();
    expect(playerHint(answer, answer).right).toBe(true);
  });

  it("picks different sets for a round, and writes the score to share", () => {
    let i = 0;
    const picked = pickSome([1, 2, 3, 4, 5], 3, () => ((i++ * 0.41) % 1));
    expect(new Set(picked).size).toBe(3);
    expect(pickSome([1, 2], 5, Math.random)).toHaveLength(2);
    expect(setsShare([true, false, true])).toBe("🟩🟥🟩 2/3");
  });
});

import { addResult, clock, liveStreak, readStats, setsRank, untilNextPuzzle } from "@/lib/arcade";

describe("the Arcade's streaks and scores", () => {
  it("counts a run of solved days, once a day, and ends it on a miss or a skipped day", () => {
    let s = readStats("");
    s = addResult(s, 5, true);
    s = addResult(s, 5, false); // the same day again changes nothing
    expect(s).toMatchObject({ last: 5, won: true, streak: 1, played: 1, wins: 1 });
    s = addResult(s, 6, true);
    expect(s.streak).toBe(2);
    expect(liveStreak(s, 7)).toBe(2); // still alive before today's is played
    expect(liveStreak(s, 8)).toBe(0); // a day was skipped
    s = addResult(s, 8, true);
    expect(s).toMatchObject({ streak: 1, best: 2 });
    s = addResult(s, 9, false);
    expect(s).toMatchObject({ streak: 0, best: 2, played: 4, wins: 3 });
    expect(liveStreak(s, 9)).toBe(0);
  });

  it("reads a damaged record as an empty one", () => {
    expect(readStats("{oops")).toMatchObject({ last: 0, streak: 0 });
    expect(readStats('{"last":"x","streak":-4,"won":"yes"}')).toMatchObject({ last: 0, streak: 0, won: false });
  });

  it("counts down to midnight UTC", () => {
    expect(untilNextPuzzle(ARCADE_FIRST_DAY)).toBe(86400_000);
    expect(untilNextPuzzle(ARCADE_FIRST_DAY + 86400_000 - 1000)).toBe(1000);
    expect(clock(7 * 3600_000 + 4 * 60_000 + 9000)).toBe("07:04:09");
    expect(clock(-5)).toBe("00:00:00");
  });

  it("greets a score out of ten", () => {
    expect([10, 8, 5, 4].map((n) => setsRank(n, 10))).toEqual(["perfect", "top8", "pools", "out"]);
  });
});

import { regionHint } from "@/lib/arcade";
import { PLAYER_REGIONS } from "@/lib/arcadeRegions";

describe("Guess the player's region hint", () => {
  it("says same region, same country or another country, and nothing when one isn't known", () => {
    const ca = { country: "United States", place: "California" };
    expect(regionHint(ca, { country: "United States", place: "california " })).toBe("place");
    expect(regionHint(ca, { country: "United States", place: "NY" })).toBe("country");
    expect(regionHint(ca, { country: "United States", place: null })).toBe("country");
    expect(regionHint(ca, { country: "Japan", place: "Kantō" })).toBe("other");
    expect(regionHint(ca, { country: null })).toBeNull();
    expect(playerHint(player({ ...ca }), player({ slug: "2", ...ca })).region).toBe("place");
  });

  it("has SmashWiki's regions with one spelling per country, each for at least one game", () => {
    const all = Object.values(PLAYER_REGIONS);
    expect(all.length).toBeGreaterThan(500);
    expect(all.every((r) => r.country && r.games.length > 0)).toBe(true);
    expect(all.some((r) => /^(usa|united states of america|the netherlands)$/i.test(r.country) || r.country === "united states")).toBe(false);
    expect(PLAYER_REGIONS.mang0).toMatchObject({ country: "United States", place: "California" });
  });
});

describe("guess the player: what the guesses pin down (round 1553)", () => {
  it("narrows each number from both sides and stops at a match", () => {
    expect(knownText(knownRange([]))).toBe("?");
    expect(knownText(knownRange([{ value: 3, hint: "higher" }]))).toBe("≥ 4");
    expect(knownText(knownRange([{ value: 3, hint: "higher" }, { value: 9, hint: "lower" }]))).toBe("4–8");
    expect(knownText(knownRange([{ value: 3, hint: "higher" }, { value: 5, hint: "lower" }]))).toBe("4");
    expect(knownRange([{ value: 9, hint: "lower" }, { value: 6, hint: "same" }])).toEqual({ lo: 6, hi: 6, exact: true });
    expect(knownText(knownRange([{ value: 1, hint: "lower" }], 0))).toBe("0");
    expect(knownText(knownRange([{ value: 5, hint: "lower" }], 0))).toBe("≤ 4");
  });
  it("shortens countries for the tiles", () => {
    expect(shortCountry("United States")).toBe("US");
    expect(shortCountry("United Kingdom")).toBe("UK");
    expect(shortCountry("Japan")).toBe("Japan");
    expect(shortCountry("Netherlands")).toBe("Net.");
    expect(shortCountry("Canada")).toBe("Can.");
  });
  it("knows the main and where they're from once a guess shares them", () => {
    const p = (slug: string, main: string, country: string, place: string | null) => ({ slug, name: slug, wins: 1, top8s: 6, firstYear: 2010, lastYear: 2020, main, mainName: main, country, place });
    const answer = p("a", "fox", "USA", "Texas");
    const k = playerKnown([p("b", "falco", "Japan", null), p("c", "fox", "USA", "Texas")], answer);
    expect(k.main).toBe(true);
    expect(k.from).toBe("USA · Texas");
    expect(playerKnown([p("b", "falco", "USA", "Ohio")], answer)).toMatchObject({ main: false, from: "USA" });
  });
});

describe("the next daily after one ends (round 1625)", () => {
  it("offers the same puzzle's other game, then the first not played, then nothing", () => {
    expect(nextDaily("player:melee", new Set(["player:melee"]))).toBe("player:ultimate");
    expect(nextDaily("major:ultimate", new Set(["major:ultimate"]))).toBe("major:melee");
    expect(nextDaily("major:ultimate", new Set(["major:ultimate", "major:melee"]))).toBe("player:melee");
    expect(nextDaily("player:ultimate", new Set(["player:melee", "major:melee", "major:ultimate"]))).toBe("gauntlet");
    expect(nextDaily("gauntlet", new Set())).toBe("player:melee");
    expect(nextDaily("gauntlet", new Set(DAILIES))).toBeNull();
  });
});
