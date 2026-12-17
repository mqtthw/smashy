// Guess the major's grand finals picture (round 1176).
import { describe, expect, it } from "vitest";
import { decidingFinal, faceOffWatch, finalsReplay, meleeIds, tauntState } from "@/lib/finalsScene";

const set = (set_id: string, round: string, p1: string, p2: string, major_slug = "m", game = "melee") => ({ set_id, major_slug, game, round, p1_name: p1, p2_name: p2 });
const major = { slug: "m", game: "melee", top8: ["Mang0", "Zain", "Hungrybox"] };

describe("the grand finals picture", () => {
  it("finds the set that decided a major: the reset when there was one", () => {
    const gf = set("1", "Grand Final", "C9 | Mang0", "PG | Zain");
    const reset = set("2", "Grand Final Reset", "PG | Zain", "C9 | Mang0");
    expect(decidingFinal([gf], major)?.set_id).toBe("1");
    expect(decidingFinal([gf, reset], major)?.set_id).toBe("2");
  });

  it("takes none when it can't be told: another bracket's final, another major or game, or two that fit", () => {
    expect(decidingFinal([set("3", "Grand Final", "Amateur A", "Amateur B")], major)).toBeNull();
    expect(decidingFinal([set("1", "Grand Final", "Mang0", "Zain", "other")], major)).toBeNull();
    expect(decidingFinal([set("1", "Grand Final", "Mang0", "Zain", "m", "ultimate")], major)).toBeNull();
    expect(decidingFinal([set("1", "Grand Final", "Mang0", "Zain"), set("4", "Grand Final", "Zain", "Mang0")], major)).toBeNull();
    expect(decidingFinal([set("1", "Winners Final", "Mang0", "Zain")], major)).toBeNull();
  });

  it("gives a replay only for that set, and only when Lunar has most of it", () => {
    const finals = { m: [{ set: "sgg-2", replay: "a".repeat(24), games: 5, players: ["a", "b"] as [string, string] }, { set: "sgg-9", replay: "b".repeat(24), games: 2, players: ["a", "b"] as [string, string] }] };
    expect(finalsReplay("m", "2", finals)).toBe("a".repeat(24));
    expect(finalsReplay("m", "9", finals)).toBeNull();
    expect(finalsReplay("m", "1", finals)).toBeNull();
    expect(finalsReplay("other", "2", finals)).toBeNull();
  });

  it("knows Melee's characters by name", () => {
    expect(meleeIds("Fox")).toEqual({ external: 2, internal: 1 });
    expect(meleeIds("Mr. Game & Watch")).toEqual({ external: 3, internal: 24 });
    expect(meleeIds("Ice Climbers")).toEqual({ external: 14, internal: 10 });
    expect(meleeIds("Steve")).toBeNull();
  });

  it("builds the face-off: both standing, each taunting in turn, facing each other", () => {
    const sides = [{ name: "A", character: "Falco" }, { name: "B", character: "Jigglypuff" }];
    expect(faceOffWatch(sides)?.frames).toBe(60);
    const w = faceOffWatch(sides, [{ wait: 30, taunt: 50 }, { wait: 40, taunt: 80 }])!;
    expect(w.frames).toBe(70 + 50 + 70 + 80 + 70);
    const [a, b] = w.tracks;
    expect([a.facing[0], b.facing[0], a.x[0] < b.x[0]]).toEqual([1, -1, true]);
    // A taunts from frame 70 for 50 frames; B from 190 for 80.
    expect([a.state[69], a.state[70], a.state[119], a.state[120]]).toEqual([14, tauntState(1), tauntState(1), 14]);
    expect([b.state[189], b.state[190], b.state[269], b.state[270]]).toEqual([14, tauntState(-1), tauntState(-1), 14]);
    expect([a.counter[70], a.counter[119], a.counter[120], a.counter[35]]).toEqual([0, 49, 0, 5]);
    expect(w.tracks.every((t) => t.present.every((p) => p === 1))).toBe(true);
  });

  it("gives the Ice Climbers their partner, and no scene for a character Melee doesn't have", () => {
    expect(faceOffWatch([{ name: "A", character: "Ice Climbers" }, { name: "B", character: "Fox" }])!.tracks.map((t) => [t.kind[0], t.follower])).toEqual([[10, false], [11, true], [1, false]]);
    expect(faceOffWatch([{ name: "A", character: "Steve" }, { name: "B", character: "Fox" }])).toBeNull();
  });
});
