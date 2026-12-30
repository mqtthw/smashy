// The weekly Discord post of an area's Smash events (round 1685): which events are in it and how it reads. Pure
// functions, so the page's preview and the post in the channel are always the same thing. Sending: localsPostRun.ts.
import { citiesIn, cityPath, citySlugFor, type City } from "./cityEvents";
import { NEAR_KM, kmBetween, type Point } from "./distance";
import { plain } from "./discordMessages";
import { formatEventDate, formatEventTime } from "./format";
import { GAMES, type GameKey } from "./games";
import { translate, type Lang } from "./i18n/core";
import { regionName } from "./regions";
import type { SmashyTournament } from "./startgg";
import { onHoliday, predictWeeklies } from "./weeklies";

/** On every link in the post, so Admin's "Where people come from" shows what it brings. */
export const LOCALS_REF = "discord-weekly";
/** Rows in one post. With more on, the biggest are listed and the rest are a link. */
export const LOCALS_MAX = 20;
const WEEK = 7 * 86400;
const DESCRIPTION_MAX = 3900; // Discord allows 4096
const GOLD = 0xffd23f;

export type WeekRow = {
  href: string;
  name: string;
  city: string | null;
  startAt: number;
  timezone: string | null;
  games: GameKey[];
  /** The biggest bracket: signed up so far, or what a weekly usually gets. Only used to choose what fits. */
  players: number;
  /** A weekly that isn't posted yet; "holiday" when it may be skipped. */
  expected: false | "expected" | "holiday";
};
export type Week = { city: City | null; rows: WeekRow[] };

type Lists = { tournaments: SmashyTournament[]; recent: SmashyTournament[] };

/** What starts in the next seven days in a region, or in and around one of its cities. Null for a city it doesn't have. */
export function weekAhead(lists: Lists, slug: string | null, now: number): Week | null {
  const cities = citiesIn(lists);
  const city = slug ? cities.find((c) => c.slug === slug) : null;
  if (city === undefined) return null;
  const at = new Map(cities.map((c) => [c.slug, c.at]));
  const near = (name: string | null, venue: Point | null) => {
    if (!city) return true;
    const own = citySlugFor(name);
    if (own === city.slug) return true;
    const where = venue ?? at.get(own) ?? null;
    return !!where && !!city.at && kmBetween(city.at, where) <= NEAR_KM;
  };
  // Pages a TO keeps old videos or results on ("… Archive"), dated ahead at midnight: nobody can go to them.
  const real = (t: SmashyTournament) => !/\barchive\b/i.test(t.name);
  const soon = (startAt: number) => startAt > now && startAt < now + WEEK;
  // In a list a few days old, last week's local is still among the posted ones: it counts as history.
  const ended = (t: SmashyTournament) => (t.endAt ?? t.startAt + 12 * 3600) < now;
  const past = new Map([...lists.recent, ...lists.tournaments.filter(ended)].map((t) => [t.id, t]));
  const posted = lists.tournaments
    .filter((t) => real(t) && soon(t.startAt) && near(t.city, typeof t.lat === "number" && typeof t.lng === "number" ? { lat: t.lat, lng: t.lng } : null))
    .map((t): WeekRow => ({
      href: `/events/${t.slug}`,
      name: t.name,
      city: t.city,
      startAt: t.startAt,
      timezone: t.timezone,
      games: [...new Set(t.events.map((e) => e.game))],
      players: Math.max(0, ...t.events.map((e) => e.numEntrants ?? 0)),
      expected: false,
    }));
  const expected = predictWeeklies([...past.values()], lists.tournaments.filter((t) => !ended(t)), now)
    .filter((w) => soon(w.startAt) && near(w.city, null))
    .map((w): WeekRow => ({
      href: `/events/weekly/${w.id}`,
      name: w.seriesName,
      city: w.city,
      startAt: w.startAt,
      timezone: w.timezone,
      games: w.games.map((g) => g.game),
      players: Math.max(0, ...w.games.map((g) => g.typicalEntrants)),
      expected: onHoliday(w.startAt, w.timezone) ? "holiday" : "expected",
    }));
  return { city: city ?? null, rows: [...posted, ...expected].sort((a, b) => a.startAt - b.startAt) };
}

export type LocalsPost = {
  title: string;
  /** The area's own page. */
  href: string;
  days: { label: string; rows: { name: string; href: string; detail: string }[] }[];
  /** How many didn't fit. */
  more: number;
  /** Whether a weekly in it isn't posted yet, so the word is explained. */
  expected: boolean;
};

/** "/events/x" with the word that says where the visitor came from. */
export const withRef = (href: string) => `${href}${href.includes("?") ? "&" : "?"}ref=${LOCALS_REF}`;

/** The post for an area; null on a quiet week. `max` rows, the biggest events when there are more. */
export function localsPost(week: Week, area: { region: string; game: GameKey | null; lang: Lang }, max = LOCALS_MAX): LocalsPost | null {
  const { region, game, lang } = area;
  const rows = week.rows.filter((r) => !game || r.games.includes(game));
  if (!rows.length) return null;
  const kept = new Set([...rows].sort((a, b) => b.players - a.players || a.startAt - b.startAt).slice(0, max));
  const days = new Map<string, LocalsPost["days"][number]>();
  for (const r of rows) {
    if (!kept.has(r)) continue;
    const label = formatEventDate(r.startAt, r.timezone, lang);
    const day = days.get(label) ?? days.set(label, { label, rows: [] }).get(label)!;
    day.rows.push({
      name: r.name.replace(/\s+/g, " ").trim(),
      href: withRef(r.href),
      detail: [
        // With one game chosen, saying it on every line adds nothing.
        !game && r.games.map((g) => GAMES[g].short).join(", "),
        formatEventTime(r.startAt, r.timezone, lang),
        (!week.city || citySlugFor(r.city) !== week.city.slug) && r.city?.split(",")[0].trim(),
        r.expected && translate(lang, r.expected === "holiday" ? "browse.expectedHoliday" : "browse.expected"),
      ].filter(Boolean).join(" · "),
    });
  }
  const what = game ? GAMES[game].short : "Smash";
  return {
    title: week.city ? translate(lang, "browse.dl.titleCity", { game: what, place: week.city.name }) : translate(lang, "browse.dl.titleRegion", { game: what, place: regionName(region) }),
    href: withRef(week.city ? cityPath(region, week.city.slug) : `/events?region=${encodeURIComponent(region)}`),
    days: [...days.values()],
    more: rows.length - kept.size,
    expected: [...kept].some((r) => r.expected),
  };
}

/** One post as Discord wants it. Nothing in it can ping anyone. `hello`: the line above the first one. */
export function localsMessage(post: LocalsPost | null, lang: Lang, site: string, hello?: string): Record<string, unknown> {
  const url = (href: string) => new URL(href, site).toString();
  const base = { username: "Smashy", allowed_mentions: { parse: [] }, ...(hello ? { content: hello } : {}) };
  if (!post) return base;
  const lines: string[] = [];
  let left = post.more;
  let size = 0;
  let full = false;
  for (const day of post.days) {
    const head = `${lines.length ? "\n" : ""}**${plain(day.label)}**`;
    let headed = false;
    for (const r of day.rows) {
      const line = `[${plain(r.name)}](${url(r.href)}) · ${plain(r.detail)}`;
      const cost = line.length + 1 + (headed ? 0 : head.length + 1);
      if (full || size + cost > DESCRIPTION_MAX) {
        full = true;
        left++;
        continue;
      }
      if (!headed) lines.push(head);
      headed = true;
      lines.push(line);
      size += cost;
    }
  }
  if (left > 0) lines.push(`\n[${translate(lang, "browse.dl.more", { n: left })}](${url(post.href)})`);
  return { ...base, embeds: [{ title: post.title.slice(0, 250), url: url(post.href), description: lines.join("\n"), color: GOLD, footer: { text: [post.expected && translate(lang, "browse.dl.expected"), translate(lang, "browse.dl.footer")].filter(Boolean).join("\n") } }] };
}
