import { describe, expect, it } from "vitest";
import { BADGE_TIERS, BADGE_TRACKS, earnedBadges, nextTier, parseCredits } from "@/lib/badges";

describe("profile badges", () => {
  it("no badge at zero; the invite badges arrive at 1, 5 and 25", () => {
    const tierAt = (n: number) => earnedBadges(parseCredits({ invited: n })).find((b) => b.track === "invited")?.tier ?? 0;
    expect([0, 1, 4, 5, 24, 25, 1000].map(tierAt)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
  it("shows one badge per track (the highest), with the count and what the next one needs", () => {
    expect(earnedBadges(parseCredits({ invited: 7 }))).toEqual([{ track: "invited", tier: 2, count: 7, next: 25 }]);
    expect(earnedBadges(parseCredits({ invited: 25 }))[0].next).toBeNull();
    expect(nextTier("invited", 0)).toBe(1);
  });
  it("contributor badges: brackets run, VODs added and approved suggestions each earn their own", () => {
    const got = earnedBadges(parseCredits({ invited: 0, hosted: 5, vods: 9, helped: 30 }));
    expect(got.map((b) => [b.track, b.tier, b.next])).toEqual([["hosted", 2, 25], ["vods", 1, 10], ["helped", 3, null]]);
  });
  it("nothing is earned by posting or commenting: there is no such kind of credit", () => {
    expect(BADGE_TRACKS).toEqual(["champion", "played", "invited", "hosted", "vods", "helped"]);
    expect(earnedBadges(parseCredits({ posts: 5000, comments: 9000, replies: 100, likes: 100 }))).toEqual([]);
  });
  it("every track has three rising milestones", () => {
    for (const track of BADGE_TRACKS) {
      const [a, b, c] = BADGE_TIERS[track];
      expect(a >= 1 && a < b && b < c).toBe(true);
    }
  });
  it("a count that isn't a whole number of zero or more earns nothing", () => {
    for (const bad of [null, undefined, "5", [], { invited: "25" }, { invited: -3 }, { invited: 2.5 }, { invited: NaN }, { invited: Infinity }, { invited: null }, { other: 99 }]) {
      expect(earnedBadges(parseCredits(bad))).toEqual([]);
    }
  });
});
