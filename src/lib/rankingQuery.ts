// What a Rankings address asks for (round 1693): the game, points or rating, one character's players, and a past month
// ("2023-12", ratings only). Shared by the page, its filters and its picture. Plain logic, for tests.
import { CHARACTERS } from "./characters";
import { isGameKey, type GameKey } from "./games";

export const RANKED_GAMES: GameKey[] = ["melee", "ultimate", "pplus", "smash64"];
export type RankView = "points" | "rating";
export type RankQuery = { game: GameKey; view: RankView; char: string | null; asOf: string | null };

type Raw = string | string[] | undefined | null;
const one = (v: Raw) => (Array.isArray(v) ? v[0] : v) ?? "";

export function readRankQuery(get: (key: string) => Raw): RankQuery {
  const g = one(get("game"));
  const game: GameKey = isGameKey(g) && RANKED_GAMES.includes(g) ? g : "melee";
  const view: RankView = one(get("view")) === "rating" ? "rating" : "points";
  const c = one(get("char"));
  const char = CHARACTERS[game].some((x) => x.key === c) ? c : null;
  const m = one(get("asof"));
  return { game, view, char, asOf: view === "rating" && /^20\d\d-(0[1-9]|1[0-2])$/.test(m) ? m : null };
}

const params = (q: Partial<RankQuery> & { game: GameKey }) => {
  const p = new URLSearchParams({ game: q.game });
  if (q.view === "rating") p.set("view", "rating");
  if (q.char) p.set("char", q.char);
  if (q.asOf && q.view === "rating") p.set("asof", q.asOf);
  return p;
};
export const rankHref = (q: Partial<RankQuery> & { game: GameKey }) => `/rankings?${params(q)}`;
export const rankPictureHref = (q: Partial<RankQuery> & { game: GameKey }, lang: string) => {
  const p = params(q);
  if (lang !== "en") p.set("lang", lang);
  return `/rankings/picture.png?${p}`;
};

/** One character's players from a ranking, numbered among themselves (ties stay ties). `overall`: their place in it all. */
export function onlyCharacter<R extends { rank: number }>(rows: R[], mains: (r: R) => string[] | undefined, char: string | null): (R & { overall: number })[] {
  if (!char) return rows.map((r) => ({ ...r, overall: r.rank }));
  const out: (R & { overall: number })[] = [];
  let place = 0;
  rows.filter((r) => mains(r)?.includes(char)).forEach((r, i, all) => {
    if (i === 0 || r.rank !== all[i - 1].rank) place = i + 1;
    out.push({ ...r, rank: place, overall: r.rank });
  });
  return out;
}

/** The characters a ranking's players mostly play, most players first: what the character filter offers. */
export function charactersIn(lists: (string[] | undefined)[]): string[] {
  const n = new Map<string, number>();
  for (const l of lists) for (const c of l ?? []) n.set(c, (n.get(c) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
}

/** "December 2023" in the reader's language. */
export const monthName = (month: string, locale: string, style: "long" | "short" = "long") =>
  new Intl.DateTimeFormat(locale, { month: style, year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-15T00:00:00Z`));
