// The bot's tournament-player answers (round 1074): /player for someone who isn't a Smashy member, and /h2h.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/supabase/guest", () => ({ createGuestClient: () => ({}) }));
vi.mock("@/lib/hostedEvents", () => ({ getMyActiveHostedSets: async () => [] }));
vi.mock("@/lib/brackets/startgg", () => ({ getMySets: async () => [] }));
vi.mock("@/lib/seasons", () => ({ currentSeasonOf: async () => null, getSeasonEvents: async () => [], getStandings: async () => [], seasonRanksFor: async () => [], seasonsCounting: async () => [] }));
const players: Record<string, { playerId: string; tag: string; prefix: string | null }[]> = {
  mang0: [{ playerId: "1000", tag: "Mang0", prefix: "C9" }],
  zain: [{ playerId: "2000", tag: "Zain", prefix: null }],
  hidden: [{ playerId: "3000", tag: "Hidden", prefix: null }],
  two: [{ playerId: "4000", tag: "Two", prefix: null }, { playerId: "4001", tag: "two", prefix: null }],
};
vi.mock("@/lib/playerIndex", () => ({ searchSavedPlayers: async (q: string) => players[q.toLowerCase()] ?? [] }));
vi.mock("@/lib/playerStats", () => ({ playerOnSmashy: async (id: string) => ({ allowed: id !== "3000", handle: null }) }));
vi.mock("@/lib/majorEvents", () => ({
  getPlayerMajors: async () => [
    { slug: "genesis-9", majorName: "Genesis 9", startAt: "2023-04-07", game: "melee", eventName: "Melee Singles", entrants: 1000, place: 1, side: false },
    { slug: "evo-2023", majorName: "Evo 2023", startAt: "2023-08-04", game: "melee", eventName: "Melee", entrants: 900, place: 5, side: false },
    { slug: "doubles", majorName: "Genesis 9", startAt: "2023-04-07", game: "melee", eventName: "Doubles", entrants: 300, place: 2, side: true },
  ],
}));
vi.mock("@/lib/majorSets", () => ({
  getMajorHeadToHead: async () => [
    { setId: "1", majorSlug: "g", majorName: "Genesis 9", startAt: "2023-04-07", game: "melee", phase: null, round: "Grand Final", aWon: true, aScore: 3, bScore: 1, aChars: [], bChars: [] },
    { setId: "2", majorSlug: "e", majorName: "Evo 2023", startAt: "2023-08-04", game: "melee", phase: null, round: null, aWon: false, aScore: 2, bScore: 3, aChars: [], bChars: [] },
  ],
}));

const { competitorText, headToHeadText } = await import("@/lib/discordBot");
const t = (key: string, values?: Record<string, unknown>) => `${key}${values ? JSON.stringify(values) : ""}`;

describe("the bot's tournament-player answers", () => {
  it("/player: a place reads as one in each language", async () => {
    const { translate } = await import("@/lib/i18n/core");
    const line = async (lang: "en" | "es" | "ja" | "fr") => (await competitorText("Mang0", ((k: never, v: never) => translate(lang, k, v)) as never))!.split("\n")[2];
    expect(await line("en")).toBe("• 1st at Genesis 9 (Melee, 2023)");
    expect(await line("es")).toBe("• 1.º en Genesis 9 (Melee, 2023)");
    expect(await line("ja")).toBe("• Genesis 9で1位（Melee、2023年）");
    expect(await line("fr")).toBe("• 1er à Genesis 9 (Melee, 2023)");
  });

  it("/player: majors entered, top 8s and wins (side events left out), the best three, and their page", async () => {
    const text = (await competitorText("Mang0", t as never))!;
    expect(text).toContain("**C9 \\| Mang0**"); // the bar escaped for Discord
    expect(text).toContain(`alert.bot.compMajors{"majors":2,"top8":2,"wins":1}`);
    expect(text).toContain("Genesis 9");
    expect(text).toContain("/players/1000");
  });

  it("/player: nobody for a hidden player, an unknown tag, or two players with the same tag", async () => {
    expect(await competitorText("Hidden", t as never)).toBeNull();
    expect(await competitorText("Nobody", t as never)).toBeNull();
    expect(await competitorText("Two", t as never)).toBeNull();
  });

  it("/h2h: the record at majors, newest sets, and the compare page", async () => {
    const text = await headToHeadText("Mang0", "Zain", t as never);
    expect(text).toContain(`alert.bot.h2hRecord{"a":"Mang0","b":"Zain","aWins":1,"bWins":1}`);
    expect(text).toContain("• Mang0 3–1 · Genesis 9 · Grand Final");
    expect(text).toContain("/players/compare?a=1000&b=2000");
    expect(await headToHeadText("Mang0", "Hidden", t as never)).toContain("alert.bot.h2hNotFound");
  });
});
