import { describe, expect, it } from "vitest";
import { mainEvents, toWatch } from "@/lib/watchPick";

describe("who to watch at a major (round 1699)", () => {
  it("takes each rated game's biggest bracket, biggest first", () => {
    const e = (name: string, game: "melee" | "ultimate" | "brawl", entrants: number) => ({ name, game, entrants });
    expect(mainEvents([e("Ultimate Amateur", "ultimate", 90), e("Melee Singles", "melee", 582), e("Ultimate Singles", "ultimate", 560), e("Brawl", "brawl", 700)]).map((x) => x.name)).toEqual(["Melee Singles", "Ultimate Singles"]);
    expect(mainEvents([])).toEqual([]);
  });
  it("lists entrants by rating, under the name they entered with", () => {
    const list = [{ playerId: "1", rank: 1, rating: 2500 }, { playerId: "2", rank: 2, rating: 2400, chars: ["fox"] }, { playerId: "3", rank: 9, rating: 2100 }];
    const entrants = [{ name: "Ninth", seed: null, playerId: "3" }, { name: "Nobody", seed: 1, playerId: "77" }, { name: "Guest", seed: null, playerId: null }, { name: "Second", seed: 4, playerId: "2" }, { name: "Second again", seed: 4, playerId: "2" }];
    const got = toWatch(entrants, list, 8);
    expect(got.rated).toBe(2);
    expect(got.top.map((p) => [p.playerId, p.rank, p.seed])).toEqual([["2", 2, 4], ["3", 9, null]]);
    expect(toWatch(entrants, list, 1).top).toHaveLength(1);
  });
});
