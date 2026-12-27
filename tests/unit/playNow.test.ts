// "I want to play now" (round 398): the @matchmaking rule and what the phone alerts say.
import { describe, expect, it } from "vitest";
import { translate, type Lang, type MessageKey, type Values } from "@/lib/i18n/core";
import { isPlayGame, localInputValue, quickTimes, slowModeKey, tagsMatchmaking } from "@/lib/playGames";
import type { EventRow } from "@/lib/eventRows";
import { playPicks } from "@/lib/nearbyPicks";
import { notificationPush, type PushNotificationInput } from "@/lib/pushText";

const tr = (lang: Lang) => (key: MessageKey, values?: Values) => translate(lang, key, values);
const base: PushNotificationInput = { type: "play_request", actor: { tag: "Ada", handle: "ada" }, post: null, majorName: null, majorSlug: null, conversationId: null, eventName: "melee", eventHref: "/play?room=melee#requests" };

describe("@matchmaking", () => {
  it("counts the tag on its own, in any case, anywhere in the message", () => {
    expect(tagsMatchmaking("@matchmaking anyone?")).toBe(true);
    expect(tagsMatchmaking("anyone up? @MatchMaking")).toBe(true);
    expect(tagsMatchmaking("games (@matchmaking)")).toBe(true);
  });
  it("doesn't count longer words or emails", () => {
    expect(tagsMatchmaking("@matchmakingbot")).toBe(false);
    expect(tagsMatchmaking("me@matchmaking")).toBe(false);
    expect(tagsMatchmaking("matchmaking")).toBe(false);
  });
});

describe("chat's slow mode", () => {
  it("has a phrase for each of the database's two messages", () => {
    expect(slowModeKey("Slow mode: wait a few seconds between messages.")).toBe("play.err.slow");
    expect(slowModeKey("Slow mode: wait a minute before sending more.")).toBe("play.err.slowMinute");
    expect(slowModeKey("new row violates check constraint")).toBeNull();
  });
});

describe("play games", () => {
  it("are the games with a Play room", () => {
    expect(isPlayGame("melee")).toBe(true);
    expect(isPlayGame("general")).toBe(false);
    expect(isPlayGame(undefined)).toBe(false);
  });
});

describe("play alerts", () => {
  it("name the person and the game, and open the Play tab", () => {
    expect(notificationPush(base)).toEqual({ title: "Ada wants to play Melee now", body: "Tap to answer. It ends in 15 minutes.", url: "/play?room=melee#requests", tag: "play-request-ada" });
    expect(notificationPush({ ...base, type: "play_accepted" })?.title).toBe("Ada is ready to play Melee");
    expect(notificationPush({ ...base, type: "play_ping", eventHref: "/play?room=melee" })?.url).toBe("/play?room=melee");
  });
  it("are in the reader's language", () => {
    expect(notificationPush(base, tr("es"))?.title).toBe("Ada quiere jugar Melee ahora");
    expect(notificationPush(base, tr("fr"))?.title).toBe("Ada veut jouer à Melee maintenant");
    expect(notificationPush(base, tr("ja"))?.title).toBe("Adaさんが今すぐMeleeで対戦したがっています");
  });
});

describe("chat contact-info rule", () => {
  it("lets the @matchmaking tag through and still refuses other handles", async () => {
    const { chatContactInfoReason } = await import("@/lib/guardrails");
    expect(chatContactInfoReason("@matchmaking anyone?")).toBeNull();
    expect(chatContactInfoReason("@MATCHMAKING")).toBeNull();
    expect(chatContactInfoReason("@matchmaking_bob")).not.toBeNull();
    expect(chatContactInfoReason("add @someone")).not.toBeNull();
    expect(chatContactInfoReason("@matchmaking.com")).not.toBeNull();
  });
});

describe("times to offer first (round 1668)", () => {
  const offered = (now: Date) => quickTimes(now).map(localInputValue);
  it("are tonight, tomorrow night and Saturday afternoon, soonest first", () => {
    expect(offered(new Date(2026, 11, 28, 12))).toEqual(["2026-12-28T20:00", "2026-12-29T20:00", "2027-01-02T15:00"]); // a Monday
  });
  it("skip tonight once it's too late for it", () => {
    expect(offered(new Date(2026, 11, 28, 19, 45))).toEqual(["2026-12-29T20:00", "2027-01-02T15:00"]);
  });
  it("on a Saturday evening, offer next Saturday", () => {
    expect(offered(new Date(2027, 0, 2, 18))).toEqual(["2027-01-02T20:00", "2027-01-03T20:00", "2027-01-09T15:00"]);
  });
});

describe("Play's events near you", () => {
  const soon = Math.floor(Date.now() / 1000) + 3600;
  const row = (key: string, game: "melee" | "ultimate", more: Partial<EventRow> = {}): EventRow => ({ key, href: `/events/${key}`, name: key, city: null, venueName: null, startAt: soon, timezone: null, games: [{ game, entrants: null }], events: [], expected: false, live: false, ...more });
  it("are for the room's game, still to come or on now, and never a weekly a holiday may skip", () => {
    const rows = [row("over", "ultimate", { startAt: soon - 90_000 }), row("on", "ultimate", { startAt: soon - 7200, live: true }), row("melee", "melee"), row("skipped", "ultimate", { holiday: true }), row("next", "ultimate")];
    expect(playPicks(rows, "ultimate").map((r) => r.key)).toEqual(["on", "next"]);
    expect(playPicks(rows, null).map((r) => r.key)).toEqual(["on", "melee", "next"]);
  });
});

describe("alerts about game times", () => {
  it("say who, the game, and open the times", () => {
    const time = { ...base, eventHref: "/play?room=melee#times" };
    expect(notificationPush({ ...time, type: "play_time_new" })).toMatchObject({ title: "Ada set a time to play Melee", url: "/play?room=melee#times" });
    expect(notificationPush({ ...time, type: "play_time_join" })?.title).toBe("Ada is in for your Melee games");
    expect(notificationPush({ ...time, type: "play_time_soon", actor: null })?.title).toBe("Your Melee games start soon");
    expect(notificationPush({ ...time, type: "play_time_off" }, tr("fr"))?.title).toBe("Ada a annulé les parties de Melee");
  });
});

describe("setting a game time, refused for the day", () => {
  it("says it's the 10-a-day limit, not the play requests' short one, in every language", () => {
    for (const lang of ["en", "es", "fr", "ja"] as const) {
      const text = translate(lang, "playnow.err.timeDaily");
      expect(text).toContain("10");
      expect(text).not.toBe(translate(lang, "playnow.err.tooMany"));
    }
  });
});
