import { describe, expect, it } from "vitest";
import { CHARACTERS } from "@/lib/characters";
import type { EventRow } from "@/lib/eventRows";
import { isNewMember, nextLocal, playersFor, rsvpOf, trainerFor } from "@/lib/madeForYou";
import { ULT_DI_WHO } from "@/lib/ultDi";

const row = (key: string, startAt: number, over: Partial<EventRow> = {}): EventRow => ({ key, href: `/events/${key}`, name: key, city: "Austin", venueName: null, startAt, timezone: null, games: [{ game: "melee", entrants: null }], events: [], expected: false, live: false, ...over });

describe("the page made for a member", () => {
  it("picks the next event in their city with a game they play, before a sooner one elsewhere", () => {
    const rows = [row("dallas", 110, { city: "Dallas" }), row("ult", 120, { games: [{ game: "ultimate", entrants: null }] }), row("home", 200)];
    expect(nextLocal(rows, { city: "austin", games: ["melee"] }, 100)).toMatchObject({ row: { key: "home" }, near: true });
    expect(nextLocal(rows, { city: "Houston", games: ["melee"] }, 100)).toMatchObject({ row: { key: "dallas" }, near: false });
    expect(nextLocal(rows, { city: null, games: [] }, 100)).toMatchObject({ row: { key: "dallas" }, near: false });
  });
  it("falls back to any game, and never picks one that started or a weekly a holiday may skip", () => {
    const rows = [row("running", 90, { live: true }), row("maybe", 105, { expected: true, holiday: true }), row("next", 130)];
    expect(nextLocal(rows, { city: null, games: ["brawl"] }, 100)?.row.key).toBe("next");
    expect(nextLocal(rows.slice(0, 2), { city: null, games: [] }, 100)).toBeNull();
  });
  it("answers for a weekly are for one date", () => {
    expect(rsvpOf({ href: "/events/weekly/12", expected: true, startAt: 500 })).toEqual({ kind: "weekly", ref: "12@500" });
    expect(rsvpOf({ href: "/events/some-local", expected: false, startAt: 500 })).toEqual({ kind: "tournament", ref: "some-local" });
  });
  it("opens a trainer with their character where it has it", () => {
    expect(trainerFor({ game: "melee", character: "fox" }, null)).toMatchObject({ href: "/arcade/l-cancel?as=fox", own: true });
    expect(trainerFor({ game: "melee", character: "pichu" }, null)).toMatchObject({ href: "/arcade/l-cancel", own: false });
    expect(trainerFor(null, "ultimate")).toMatchObject({ href: "/arcade/di?game=ultimate", own: false });
    expect(trainerFor(null, null).href).toBe("/arcade");
    expect(trainerFor({ game: "ultimate", character: "mii-brawler" }, null)).toMatchObject({ href: "/arcade/di?game=ultimate", own: false });
    for (const { key } of CHARACTERS.ultimate) {
      const as = new URLSearchParams(trainerFor({ game: "ultimate", character: key }, null).href.split("?")[1]).get("as");
      if (as) expect(ULT_DI_WHO as string[], key).toContain(as);
      else expect(ULT_DI_WHO as string[], key).not.toContain(key); // added to the trainer: take it off NOT_IN_DI
    }
  });
  it("shows a character's top players, never a hidden one, and the game's when there are too few", () => {
    const list = [{ playerId: "1", chars: ["fox"] }, { playerId: "2", chars: ["marth"] }, { playerId: "3", chars: ["fox", "falco"] }, { playerId: "4", chars: ["fox"] }, { playerId: "5" }];
    expect(playersFor(list, "fox", new Set(["3"]))).toEqual({ rows: [list[0], list[3]], own: true });
    expect(playersFor(list, "marth", new Set())).toEqual({ rows: list.slice(0, 3), own: false });
  });
  it("counts as new for two weeks", () => {
    const now = Date.parse("2027-01-15T00:00:00Z");
    expect(isNewMember("2027-01-02T00:00:00Z", now)).toBe(true);
    expect(isNewMember("2026-12-31T00:00:00Z", now)).toBe(false);
    expect(isNewMember(null, now)).toBe(false);
  });
});
