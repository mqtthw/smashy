// Finding and reading back "Help needed: …" and "Host: …" alerts, whatever language they were saved in.
import { describe, expect, it } from "vitest";
import { hostMessageText, startsInAnyLanguage } from "@/lib/hostedAlerts";
import { LANGS, translate, type MessageKey, type Values } from "@/lib/i18n/core";

/** What the database would do with the filter: % is anything. */
const finds = (filter: string, text: string) =>
  [...filter.matchAll(/event_name\.like\."([^"]*)"/g)].some(([, pattern]) => new RegExp(`^${pattern.split("%").map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`).test(text));

const saved = (key: MessageKey, values: Values) => LANGS.map((lang) => translate(lang, key, values).replace(/\s+/g, " ").slice(0, 200));
const event = "Weekly #3";

describe("finding an alert in any language", () => {
  it("finds a call for help, with or without a set letter", () => {
    const help = startsInAnyLanguage("alert.ev.help");
    for (const set of ["B", ""]) for (const text of saved("alert.ev.help", { who: "Fox", set, event })) expect(finds(help, text)).toBe(true);
  });

  it("finds one whose end was cut off", () => {
    const text = "x".repeat(160);
    for (const t of saved("alert.ev.hostSays", { text, event: "A long event name ".repeat(4) })) expect(finds(startsInAnyLanguage("alert.ev.hostSays"), t)).toBe(true);
    const long = { reporter: "Falco / Peach".repeat(4), winner: "Falco / Peach".repeat(4), score: "2–1", event: "A long event name ".repeat(4) };
    for (const t of saved("alert.ev.reported", long)) expect(finds(startsInAnyLanguage("alert.ev.reported"), t)).toBe(true);
  });

  it("tells the alerts about one set apart: a reported score isn't a call for help, a setup note isn't a report", () => {
    const report = saved("alert.ev.toConfirm", { winner: "Fox", loser: "Marth", score: "2–0", event });
    const help = saved("alert.ev.help", { who: "Fox", set: "B", event });
    const notes = [...saved("alert.ev.onStation", { event, station: "Setup 2" }), ...saved("alert.ev.onStationVs", { event, opponent: "Fox", station: "Setup 2" }), ...saved("alert.ev.code", { event, who: "Fox", code: "FOX#123" })];
    for (const text of report) expect(finds(startsInAnyLanguage("alert.ev.help"), text)).toBe(false);
    for (const text of help) expect(finds(startsInAnyLanguage("alert.ev.toConfirm"), text)).toBe(false);
    for (const text of notes) expect(finds(startsInAnyLanguage("alert.ev.reported"), text)).toBe(false);
    for (const text of report) expect(finds(startsInAnyLanguage("alert.ev.toConfirm"), text)).toBe(true);
  });
});

describe("the host's message on the event page", () => {
  it("is the same words from every language's alert, so it's shown once", () => {
    const texts = saved("alert.ev.hostSays", { text: "Bracket starts in 10", event }).map((a) => hostMessageText(a, event));
    expect(texts).toEqual(LANGS.map(() => "Bracket starts in 10"));
  });
  it("loses a cut-off event name too", () => {
    const text = "Bring your own controller. ".repeat(5) + "See you there";
    const name = "The Very Long Name of a Weekly at a Venue With a Long Name in San Antonio #112";
    const alerts = saved("alert.ev.hostSays", { text, event: name });
    expect(alerts.every((a) => a.length === 200)).toBe(true);
    expect(alerts.map((a) => hostMessageText(a, name))).toEqual(LANGS.map(() => text));
  });
  it("keeps brackets that belong to the message", () => {
    expect(hostMessageText("Host: Doors at 6 (side entrance) (Weekly #3)", event)).toBe("Doors at 6 (side entrance)");
    expect(hostMessageText("Host: Doors at 6 (Old name)", event)).toBe("Doors at 6 (Old name)");
  });
});
