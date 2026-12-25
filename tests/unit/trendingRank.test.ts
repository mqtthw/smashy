import { describe, expect, it } from "vitest";
import { byTrend, keepSearchFind, neverShown, rankTrending, trendScore } from "@/lib/trendingRank";

const NOW = Date.parse("2026-12-24T12:00:00Z");
const ago = (hours: number) => new Date(NOW - hours * 3600e3).toISOString();
const v = (id: string, views: number, hours: number, channelId = id) => ({ id, views, publishedAt: ago(hours), channelId });

describe("trending videos", () => {
  it("scores by views per hour, counting the first day as a whole day", () => {
    expect(trendScore(v("a", 4800, 48), NOW)).toBe(100);
    expect(trendScore(v("b", 2400, 1), NOW)).toBe(100); // an hour old: still divided by 24
  });

  it("puts the fastest first, drops anything over a week old, and takes two a channel", () => {
    const list = [v("slow", 7000, 160), v("old", 900000, 200), v("fast", 50000, 30), v("c1", 30000, 30, "ch"), v("c2", 20000, 30, "ch"), v("c3", 10000, 30, "ch")];
    expect(rankTrending(list, NOW, 10).map((x) => x.id)).toEqual(["fast", "c1", "c2", "slow"]);
    expect(rankTrending(list, NOW, 2).map((x) => x.id)).toEqual(["fast", "c1"]);
  });

  // Round 1658, from the live list of 2026-12-25: Project+ showed streams with 6 and 12 views.
  it("leaves out videos with next to no views", () => {
    const list = [v("six", 6, 30), v("ninety-nine", 99, 30), v("hundred", 100, 30), v("big", 5000, 30)];
    expect(rankTrending(list, NOW, 10).map((x) => x.id)).toEqual(["big", "hundred"]);
  });

  it("shows a channel's uploads under one title once: the fastest", () => {
    const t = (id: string, views: number, title: string, channelId = "foos") => ({ ...v(id, views, 30, channelId), title });
    const list = [t("mon", 31000, "fight ME!!!! (Portrait)"), t("tue", 52000, "fight ME!!!!  (portrait) 🔥"), t("other", 9000, "Ranked grind"), t("elsewhere", 800, "fight ME!!!! (Portrait)", "copycat")];
    // The second slot of the channel goes to its other video, not to the same stream again.
    expect(rankTrending(list, NOW, 10).map((x) => x.id)).toEqual(["tue", "other", "elsewhere"]);
    // A number in the title is a different video; a title of only emoji is never "the same".
    const weekly = [t("w379", 900, "Encore Smash #379"), t("w380", 800, "Encore Smash #380"), t("e1", 700, "🔥🔥", "x"), t("e2", 600, "🔥", "x")];
    expect(rankTrending(weekly, NOW, 10).map((x) => x.id)).toEqual(["w379", "w380", "e1", "e2"]);
  });

  it("gives the admin everything of the week, fastest first", () => {
    const list = [v("tiny", 6, 30, "ch"), v("old", 900000, 200, "ch"), v("a", 3000, 30, "ch"), v("b", 2000, 30, "ch"), v("c", 1000, 30, "ch")];
    expect(byTrend(list, NOW).map((x) => x.id)).toEqual(["a", "b", "c", "tiny"]);
  });

  it("keeps a search find only when its title or tags say Smash, and it isn't another game", () => {
    expect(keepSearchFind({ title: "Zain vs Cody - Melee Grand Finals", tags: [] })).toBe(true);
    expect(keepSearchFind({ title: "GRAND FINALS", tags: ["ssbu", "tournament"] })).toBe(true);
    expect(keepSearchFind({ title: "スマブラSP 最強決定戦", tags: [] })).toBe(true);
    expect(keepSearchFind({ title: "My ultimate gaming setup tour", tags: ["gaming"] })).toBe(false);
    expect(keepSearchFind({ title: "Smash Bros but it's Roblox", tags: [] })).toBe(false);
    expect(keepSearchFind({ title: "Brawl Stars vs Smash", tags: [] })).toBe(false);
  });

  it("never shows what Smashy doesn't feature", () => {
    expect(neverShown({ title: "Jungle Melee top 8", channelName: "x" })).toBe(true);
    expect(neverShown({ title: "Nomad vs Someone", channelName: "x" })).toBe(true);
    expect(neverShown({ title: "Top 8", channelName: "JungleMelee" })).toBe(true);
    expect(neverShown({ title: "Nomadic Fox combos", channelName: "x" })).toBe(false);
  });
});
