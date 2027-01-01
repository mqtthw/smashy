// What Smashy's optional emails say (round 1697). Two kinds: "<event> is Thursday" for an event someone said they're going
// to, and once a week "Your local is Thursday" when there's something in their city. Plain logic, for tests; sending is
// localEmailRun.ts. Event names come from start.gg, so everything is escaped.
import { sameCity } from "./cityMatch";
import type { EventRow } from "./eventRows";
import { formatEventDate, formatEventTime } from "./format";
import { GAMES, type GameKey } from "./games";
import { localeFor, type Lang, type MessageKey, type Values } from "./i18n/core";

type Tr = (key: MessageKey, values?: Values) => string;
export type Mail = { subject: string; text: string; html: string };
/** What an email shows of an event. `timezone` null: the day isn't said, since it could be the wrong one. */
export type MailEvent = { name: string; href: string; startAt: number; timezone: string | null; city: string | null; games: GameKey[]; expected: boolean };

export const WEEK_MOST = 6;
const DAY = 86_400;

export const mailEvent = (r: EventRow): MailEvent => ({ name: r.name, href: r.href, startAt: r.startAt, timezone: r.timezone, city: r.city, games: r.games.map((g) => g.game), expected: r.expected });

/** The next seven days in their own city, with a game they play (any game when they picked none). A week a holiday may skip isn't promised. */
export function weekFor(rows: EventRow[], me: { city: string | null; games: readonly GameKey[] }, now: number): MailEvent[] {
  if (!me.city?.trim()) return [];
  return rows
    .filter((r) => !r.holiday && !r.live && r.startAt > now && r.startAt < now + 7 * DAY && sameCity(me.city, r.city) && (!me.games.length || r.games.some((g) => me.games.includes(g.game))))
    .sort((a, b) => a.startAt - b.startAt)
    .slice(0, WEEK_MOST)
    .map(mailEvent);
}

const weekday = (e: MailEvent, lang: Lang) => (e.timezone ? new Intl.DateTimeFormat(localeFor(lang), { weekday: "long", timeZone: e.timezone }).format(new Date(e.startAt * 1000)) : null);
const when = (e: MailEvent, lang: Lang) => (e.timezone ? `${formatEventDate(e.startAt, e.timezone, lang)} · ${formatEventTime(e.startAt, e.timezone, lang)}` : null);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** One line, however a name was typed: a line break in a subject would start another header. */
const line = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 150);

type Links = { site: string; stop: string };

function mail(subject: string, heading: string, events: MailEvent[], foot: string, { site, stop }: Links, t: Tr, lang: Lang): Mail {
  const url = (href: string) => new URL(href, site).toString();
  const facts = (e: MailEvent) => [when(e, lang), e.city, e.games.slice(0, 4).map((g) => GAMES[g].short).join(", "), e.expected ? t("browse.expected") : null].filter(Boolean).join(" · ");
  const text = [heading, "", ...events.flatMap((e) => [line(e.name), facts(e), url(e.href), ""]), foot, `${t("alert.email.stop")}: ${stop}`].join("\n");
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#f3f4fa;font-family:Arial,Helvetica,sans-serif;color:#15182e">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #dcdff0;padding:24px">
<p style="margin:0 0 16px;font-size:14px;font-weight:bold;color:#c8201a">SMASHY</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${esc(heading)}</h1>
${events.map((e) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.5"><a href="${esc(url(e.href))}" style="color:#2b3a9e;font-weight:bold">${esc(line(e.name))}</a><br><span style="color:#4b5070;font-size:14px">${esc(facts(e))}</span></p>`).join("\n")}
<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #dcdff0;font-size:13px;line-height:1.5;color:#4b5070">${esc(foot)} <a href="${esc(stop)}" style="color:#4b5070">${esc(t("alert.email.stop"))}</a></p>
</div></body></html>`;
  return { subject, text, html };
}

/** For the events of the next two days they said they're going to (or are interested in), soonest first. */
export function reminderMail(events: MailEvent[], links: Links, t: Tr, lang: Lang): Mail {
  const e = events[0];
  const day = weekday(e, lang);
  const subject = day ? t("alert.email.going", { name: line(e.name), day }) : t("alert.email.goingSoon", { name: line(e.name) });
  return mail(subject, subject, events, t("alert.email.why"), links, t, lang);
}

/** The week in their city; null when there's nothing to say. */
export function weekMail(events: MailEvent[], city: string, links: Links, t: Tr, lang: Lang): Mail | null {
  if (!events.length) return null;
  const day = weekday(events[0], lang);
  const subject = day ? t("alert.email.local", { name: line(events[0].name), day }) : t("alert.email.goingSoon", { name: line(events[0].name) });
  return mail(subject, t("alert.digest.city", { n: events.length, place: city }), events, t("alert.email.why"), links, t, lang);
}
