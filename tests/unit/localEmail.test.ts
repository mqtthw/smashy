import { describe, expect, it } from "vitest";
import type { EventRow } from "@/lib/eventRows";
import { LANGS, translate, type Lang } from "@/lib/i18n/core";
import { mailEvent, reminderMail, weekFor, weekMail } from "@/lib/localEmail";

const NOW = Date.UTC(2027, 0, 11, 11) / 1000; // a Monday
const THU = Date.UTC(2027, 0, 15, 1) / 1000; // Thursday evening in Texas, already Friday in UTC
const row = (name: string, over: Partial<EventRow> = {}): EventRow => ({ key: name, href: `/events/${name}`, name, city: "Austin", venueName: null, startAt: THU, timezone: "America/Chicago", games: [{ game: "melee", entrants: 20 }], events: [], expected: false, live: false, ...over });
const links = { site: "https://smashy.gg/", stop: "https://smashy.gg/api/v1/email/stop?t=abc" };
const t = (lang: Lang) => (k: Parameters<typeof translate>[1], v?: Parameters<typeof translate>[2]) => translate(lang, k, v);

describe("the optional emails", () => {
  it("lists the next seven days in their own city, for the games they play", () => {
    const rows = [row("late", { startAt: NOW + 8 * 86400 }), row("dallas", { city: "Dallas" }), row("ult", { games: [{ game: "ultimate", entrants: 9 }] }), row("maybe", { holiday: true }), row("mine"), row("sooner", { startAt: NOW + 3600 })];
    expect(weekFor(rows, { city: "austin", games: ["melee"] }, NOW).map((e) => e.name)).toEqual(["sooner", "mine"]);
    expect(weekFor(rows, { city: "Austin", games: [] }, NOW).map((e) => e.name)).toEqual(["sooner", "ult", "mine"]);
    expect(weekFor(rows, { city: null, games: [] }, NOW)).toEqual([]);
    expect(weekFor(rows, { city: " ", games: [] }, NOW)).toEqual([]);
  });
  it("says the day where the event is, not the server's", () => {
    const m = reminderMail([mailEvent(row("Smash Night #4"))], links, t("en"), "en");
    expect(m.subject).toBe("Smash Night #4 is Thursday");
    expect(m.text).toContain("https://smashy.gg/events/Smash Night #4".replace(/ /g, "%20").split("#")[0]);
    expect(m.text).toContain(`Stop these emails: ${links.stop}`);
    expect(reminderMail([{ ...mailEvent(row("X")), timezone: null }], links, t("en"), "en").subject).toBe("X is coming up");
  });
  it("has a subject, a way out and no missing words in every language", () => {
    for (const lang of LANGS) {
      const m = weekMail([mailEvent(row("Local")), mailEvent(row("Other", { expected: true }))], "Austin", links, t(lang), lang)!;
      expect(m.subject, lang).toContain("Local");
      for (const part of [m.subject, m.text, m.html]) expect(part, lang).not.toMatch(/alert\.|browse\.|\{\w+\}|undefined|null/);
      expect(m.html).toContain(links.stop);
    }
    expect(weekMail([], "Austin", links, t("en"), "en")).toBeNull();
  });
  it("never lets an event's name add markup or a header", () => {
    const m = reminderMail([mailEvent(row("a", { name: 'Evil <img src=x onerror="1">\r\nBcc: x@example.com' }))], links, t("en"), "en");
    expect(m.subject).not.toMatch(/[\r\n]/);
    expect(m.html).not.toContain("<img");
  });
});
