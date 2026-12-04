// Browsing Lunar Melee from the replay player (round 1127, src/lib/lunarBrowse.ts): only checked rows and safe addresses.
import { describe, expect, it } from "vitest";
import { gamesUrl, isConnectCode, isLunarTournamentKey, parseLunarGames, parseLunarPlayers, parseLunarTournaments, playersUrl, seriesOf, tournamentsUrl } from "@/lib/lunarBrowse";

const game = (over: Record<string, unknown> = {}) => ({
  _id: "6abd2df68fe2062a80e9c4a5",
  stageName: "Battlefield",
  startAt: "2026-09-28T23:20:59.410Z",
  setId: "dir-f2308393e531e9a692e5",
  setGame: 2,
  source: "tournament",
  tournamentName: "Some Weekly #8",
  players: [
    { displayName: "Falco Fan", connectCode: "FALC#1", characterName: "Falco" },
    { displayName: "", tag: null, connectCode: null, characterName: "Popo" },
  ],
  ...over,
});

describe("parseLunarGames", () => {
  it("reads a one-on-one game, with Smashy's character keys", () => {
    const { games, pages } = parseLunarGames({ replays: [game()], pagination: { pages: 4 } });
    expect(pages).toBe(4);
    expect(games).toEqual([
      {
        replayId: "6abd2df68fe2062a80e9c4a5",
        setId: "dir-f2308393e531e9a692e5",
        setGame: 2,
        stage: "Battlefield",
        startAt: "2026-09-28T23:20:59.410Z",
        tournament: "Some Weekly #8",
        source: "tournament",
        sides: [
          { name: "Falco Fan", code: "FALC#1", character: "falco", characterName: "Falco" },
          { name: null, code: null, character: "ice-climbers", characterName: "Popo" },
        ],
      },
    ]);
  });

  it("leaves out games that aren't two players, or have a bad id", () => {
    const three = game({ players: [{}, {}, {}] });
    const badId = game({ _id: "../../etc" });
    expect(parseLunarGames({ replays: [three, badId] }).games).toEqual([]);
  });

  it("drops fields that aren't the right shape", () => {
    const [g] = parseLunarGames({ replays: [game({ setId: "evil/../x", setGame: 1.5, startAt: "yesterday", source: "ranked" })] }).games;
    expect(g).toMatchObject({ setId: null, setGame: null, startAt: null, source: null });
  });

  it("knows nothing from nothing", () => {
    expect(parseLunarGames(null)).toEqual({ games: [], pages: null });
  });
});

describe("parseLunarTournaments", () => {
  it("keeps tournaments with games and a proper key", () => {
    const json = {
      tournaments: [
        { _id: "shine-2019", name: "Shine 2019", location: "Boston, MA", lastAt: "2019-08-25T23:31:33.000Z", games: 3178 },
        { _id: "Bad Key", name: "X", games: 3 },
        { _id: "empty", name: "Empty", games: 0 },
      ],
      pagination: { pages: 10 },
    };
    expect(parseLunarTournaments(json)).toEqual({
      tournaments: [{ key: "shine-2019", name: "Shine 2019", location: "Boston, MA", lastAt: "2019-08-25T23:31:33.000Z", games: 3178, series: "shine" }],
      pages: 10,
    });
  });
});

describe("parseLunarPlayers", () => {
  it("keeps players with a connect code, once each", () => {
    const json = [
      { connectCode: "MANG#0", displayName: "mang", gameCount: 49910 },
      { connectCode: "MANG#0", displayName: "again", gameCount: 1 },
      { connectCode: "no code", displayName: "x" },
    ];
    expect(parseLunarPlayers(json)).toEqual([{ code: "MANG#0", name: "mang", games: 49910 }]);
  });
});

describe("addresses", () => {
  it("checks ids before they go into an address", () => {
    expect(isLunarTournamentKey("kotj-8")).toBe(true);
    expect(isLunarTournamentKey("../x")).toBe(false);
    expect(isConnectCode("MANG#0")).toBe(true);
    expect(isConnectCode("MANG")).toBe(false);
    expect(gamesUrl({ tournament: "../x" }, 1)).toBeNull();
    expect(gamesUrl({ player: "nope" }, 1)).toBeNull();
  });

  it("asks for the right things", () => {
    expect(gamesUrl({ tournament: "shine-2019" }, 2)).toBe("https://api.lunarmelee.com/api/replays?limit=30&page=2&tournament=shine-2019");
    expect(gamesUrl({ player: "MANG#0" }, 1)).toBe("https://api.lunarmelee.com/api/replays?limit=30&page=1&p1ConnectCode=MANG%230&source=tournament%2Cnetplay");
    expect(tournamentsUrl("", 1)).toBe("https://api.lunarmelee.com/api/tournaments?sort=recent&limit=30&page=1");
    expect(tournamentsUrl(" shine ", 1)).toContain("&q=shine");
    expect(playersUrl("mang")).toBe("https://api.lunarmelee.com/api/players/autocomplete?q=mang&limit=12");
  });

  it("groups a tournament with its series, for picking at random (round 1153)", () => {
    expect(seriesOf("weekly-night-25")).toBe("weekly-night");
    expect(seriesOf("bracket-at-the-emporium-6-1")).toBe("bracket-at-the-emporium");
    expect(seriesOf("riptide-2022", { key: "riptide", name: "Riptide" })).toBe("riptide");
    expect(seriesOf("falf")).toBe("falf");
    expect(seriesOf("falf", { key: "Not a key!" })).toBe("falf");
    expect(tournamentsUrl("", 1, "games", 100)).toBe("https://api.lunarmelee.com/api/tournaments?sort=games&limit=100&page=1");
  });
});
