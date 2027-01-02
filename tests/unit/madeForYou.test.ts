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
  it("prefers a normal drive over the soonest far away, and says how far", () => {
    const austin = { lat: 30.27, lng: -97.74 };
    const mcallen = row("mcallen", 110, { city: "McAllen", lat: 26.2, lng: -98.23 });
    const waco = row("waco", 120, { city: "Waco", lat: 31.55, lng: -97.15 });
    const sanMarcos = row("sm", 130, { city: "San Marcos", expected: true }); // a weekly has no pin: its city's is used
    const cityAt = (c: string | null) => (c === "San Marcos" ? { lat: 29.88, lng: -97.94 } : null);
    const me = { city: "Round Rock", games: ["melee" as const] };
    const close = nextLocal([mcallen, waco, sanMarcos], me, 100, austin, cityAt)!;
    expect(close).toMatchObject({ row: { key: "sm" }, near: true });
    expect(Math.round(close.km!)).toBe(47);
    expect(nextLocal([mcallen, waco], me, 100, austin)).toMatchObject({ row: { key: "waco" }, near: false });
    expect(nextLocal([mcallen, waco], me, 100)).toMatchObject({ row: { key: "mcallen" }, near: false, km: null }); // not on the map
  });
  it("looks three weeks ahead first, but a later one they can reach beats a far one", () => {
    const at = { lat: 30.27, lng: -97.74 };
    const later = 100 + 40 * 86_400;
    const close = row("close", 200, { city: "Round Rock", lat: 30.5, lng: -97.68 });
    const far = row("far", 150, { city: "McAllen", lat: 26.2, lng: -98.23 });
    const me = { city: "Austin", games: ["melee" as const] };
    expect(nextLocal([row("home", later), close, far], me, 100, at)?.row.key).toBe("close");
    expect(nextLocal([row("home", later), far], me, 100, at)).toMatchObject({ row: { key: "home" }, near: true, km: null });
    const farLater = row("farLater", later, { city: "Waco", lat: 31.55, lng: -97.15 });
    expect(nextLocal([farLater, far], me, 100, at)?.row.key).toBe("far");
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
    expect(trainerFor(null, null).href).toBe("/arcade/react");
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
